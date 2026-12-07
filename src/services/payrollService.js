import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS, DEFAULTS } from '../config/constants';
import {
  buildRateBreakdown,
  calculateEffectiveHourlyRate,
  calculateFinalPayable,
  calculateHistoricalEarnings,
  generatePayrollId,
  hasRateAnomalies,
  isPayrollFinalized,
  roundToTwoDecimals,
} from '../domain/calculators';
import { formatDateString, getMonthDateRange } from '../utils/dateTimeUtils';
import { logAdminAction } from './auditLogger';

export function subscribeToMonthlyPayroll(year, month, onData, onError) {
  if (!db) return () => {};
  return onSnapshot(
    query(
      collection(db, COLLECTIONS.PAYROLL),
      where('year', '==', Number(year)),
      where('month', '==', Number(month))
    ),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...d.data(), payrollId: d.id }))
        .sort((a, b) => (a.internName || '').localeCompare(b.internName || ''));
      onData(list);
    },
    (err) => onError?.(err?.message || 'Failed to sync monthly payroll.')
  );
}

export async function generateMonthlyPayrollBatch(year, month, adminUid = 'ADMIN') {
  const { monthStart, monthEnd } = getMonthDateRange(year, month);

  const [internsSnap, attSnap, leavesSnap, existingPayrollSnap] = await Promise.all([
    getDocs(collection(db, COLLECTIONS.INTERNS)),
    getDocs(
      query(
        collection(db, COLLECTIONS.ATTENDANCE),
        where('date', '>=', monthStart),
        where('date', '<=', monthEnd)
      )
    ),
    getDocs(query(collection(db, COLLECTIONS.LEAVE_REQUESTS), where('status', '==', 'APPROVED'))),
    getDocs(
      query(
        collection(db, COLLECTIONS.PAYROLL),
        where('year', '==', Number(year)),
        where('month', '==', Number(month))
      )
    ),
  ]);

  const interns = internsSnap.docs.map((d) => ({ ...d.data(), internId: d.id }));
  const allAttendance = attSnap.docs.map((d) => ({ ...d.data(), attendanceId: d.id }));
  const approvedLeaves = leavesSnap.docs.map((d) => ({ ...d.data(), requestId: d.id }));
  const existingMap = new Map();
  for (const d of existingPayrollSnap.docs) {
    existingMap.set(d.id, { ...d.data(), payrollId: d.id });
  }

  const batch = writeBatch(db);
  let generatedCount = 0;

  for (const intern of interns) {
    if (!intern.internId) continue;
    const internId = intern.internId;

    const monthRecords = [];
    let totalMinutes = 0;
    let attendanceDays = 0;

    for (const ar of allAttendance) {
      if (
        ar.internId === internId &&
        ar.date &&
        ar.date >= monthStart &&
        ar.date <= monthEnd
      ) {
        monthRecords.push(ar);
        if (ar.totalMinutes > 0) {
          attendanceDays++;
          totalMinutes += Number(ar.totalMinutes);
        }
      }
    }

    const isActive = String(intern.status || '').toUpperCase() === 'ACTIVE';
    if (!isActive && monthRecords.length === 0) continue;

    const payrollId = generatePayrollId(internId, year, month);
    const existing = existingMap.get(payrollId);
    if (existing && isPayrollFinalized(existing.payrollStatus)) {
      continue;
    }

    let approvedEmergencyOrOtherDays = 0;
    let unpaidLeaveDays = 0;
    for (const lr of approvedLeaves) {
      if (lr.internId === internId && lr.startDate) {
        const leaveDate = formatDateString(lr.startDate);
        if (leaveDate >= monthStart && leaveDate <= monthEnd) {
          if (String(lr.leaveType || '').toUpperCase() === 'UNPAID') {
            unpaidLeaveDays += Number(lr.totalDays || 0);
          } else {
            approvedEmergencyOrOtherDays += Number(lr.totalDays || 0);
          }
        }
      }
    }

    const totalHours = roundToTwoDecimals(totalMinutes / 60.0);
    const anomalyIds = monthRecords
      .filter((mr) => mr.totalMinutes > 0 && !(mr.applicableHourlyRate > 0) && mr.attendanceId)
      .map((mr) => mr.attendanceId);
    const anomaliesPresent = hasRateAnomalies(monthRecords);

    const grossEarnings = calculateHistoricalEarnings(monthRecords);
    const fallbackRate = intern.hourlyRate > 0 ? Number(intern.hourlyRate) : DEFAULTS.HOURLY_RATE;
    const effectiveRate = calculateEffectiveHourlyRate(grossEarnings, totalHours, fallbackRate);
    const rateBreakdown = buildRateBreakdown(monthRecords);
    const adjustments = existing ? Number(existing.adjustments || 0) : 0;
    const netPayable = calculateFinalPayable(grossEarnings, adjustments);

    batch.set(doc(db, COLLECTIONS.PAYROLL, payrollId), {
      payrollId,
      internId,
      internName: intern.fullName || 'Intern',
      departmentName: intern.departmentName || 'Digital Team',
      month: Number(month),
      year: Number(year),
      totalAttendanceDays: attendanceDays,
      totalWorkingMinutes: totalMinutes,
      totalWorkingHours: totalHours,
      approvedLeaveDays: approvedEmergencyOrOtherDays,
      unpaidLeaveDays,
      hourlyRate: effectiveRate,
      rateBreakdown,
      grossEarnings,
      adjustments,
      adjustmentReason: existing?.adjustmentReason ?? null,
      finalPayableAmount: netPayable,
      payrollStatus: anomaliesPresent ? 'PENDING_ADMIN_REVIEW' : 'PENDING_APPROVAL',
      paymentStatus: 'UNPAID',
      hasRateAnomalies: anomaliesPresent,
      rateAnomalyCount: anomalyIds.length,
      rateAnomalyAttendanceIds: anomalyIds,
      generatedAt: serverTimestamp(),
      generatedBy: adminUid || 'ADMIN',
    });

    generatedCount++;
  }

  if (generatedCount === 0) return 0;

  await batch.commit();
  await logAdminAction(
    adminUid,
    'PAYROLL_BATCH_GENERATED',
    'PAYROLL',
    `${String(year).padStart(4, '0')}_${String(month).padStart(2, '0')}`,
    `Calculated monthly stipend for ${generatedCount} students.`
  );
  return generatedCount;
}

export async function approvePayrollSlip(payrollId, adminUid = 'ADMIN') {
  const ref = doc(db, COLLECTIONS.PAYROLL, payrollId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Payroll record not found.');

  const r = snap.data();
  if (r.hasRateAnomalies || r.payrollStatus === 'PENDING_ADMIN_REVIEW') {
    throw new Error('Cannot approve statement with unresolved hourly rate anomalies.');
  }
  if (isPayrollFinalized(r.payrollStatus)) {
    throw new Error(`Payroll statement is already finalized (${r.payrollStatus}).`);
  }

  await updateDoc(ref, {
    payrollStatus: 'APPROVED',
    approvedBy: adminUid || 'ADMIN',
    approvedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await logAdminAction(
    adminUid,
    'PAYROLL_APPROVED',
    'PAYROLL',
    payrollId,
    'Approved student monthly stipend slip.'
  );
}

export async function applyPayrollAdjustment(payrollId, adjustmentAmount, reason, adminUid = 'ADMIN') {
  const amount = Number(adjustmentAmount);
  if (!Number.isFinite(amount) || amount === 0) {
    throw new Error('Adjustment amount must be a non-zero number.');
  }
  if (!reason || !reason.trim()) {
    throw new Error('Mandatory reason is required for payroll adjustments.');
  }

  const ref = doc(db, COLLECTIONS.PAYROLL, payrollId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Payroll record not found.');

  const r = snap.data();
  if (r.hasRateAnomalies || r.payrollStatus === 'PENDING_ADMIN_REVIEW') {
    throw new Error('Resolve hourly rate anomalies before applying payroll adjustments.');
  }
  if (isPayrollFinalized(r.payrollStatus)) {
    throw new Error(`Cannot adjust a finalized payroll record (${r.payrollStatus}).`);
  }

  const newAdj = roundToTwoDecimals(Number(r.adjustments || 0) + amount);
  const newNet = calculateFinalPayable(r.grossEarnings, newAdj);

  await updateDoc(ref, {
    adjustments: newAdj,
    finalPayableAmount: newNet,
    adjustmentReason: reason.trim(),
    updatedAt: serverTimestamp(),
  });

  await logAdminAction(
    adminUid,
    'PAYROLL_ADJUSTED',
    'PAYROLL',
    payrollId,
    `Applied stipend adjustment ₹${amount.toFixed(2)}. Reason: ${reason.trim()}`
  );
}

export async function recordPayrollPayment(payrollId, paymentReference, adminUid = 'ADMIN') {
  const refStr = (paymentReference || '').trim();
  if (!refStr) throw new Error('Payment reference is mandatory.');

  const ref = doc(db, COLLECTIONS.PAYROLL, payrollId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Payroll record not found.');
  if (snap.data().payrollStatus !== 'APPROVED') {
    throw new Error('Payroll statement must be APPROVED before recording disbursement.');
  }

  await updateDoc(ref, {
    payrollStatus: 'PAID',
    paymentStatus: 'PAID',
    paymentReference: refStr,
    paymentDate: serverTimestamp(),
    paidBy: adminUid || 'ADMIN',
    updatedAt: serverTimestamp(),
  });

  await logAdminAction(
    adminUid,
    'PAYROLL_PAID',
    'PAYROLL',
    payrollId,
    `Marked stipend as PAID. Payment Ref: ${refStr}`
  );
}
