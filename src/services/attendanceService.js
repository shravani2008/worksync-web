import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { calculateWorkingMinutes } from '../domain/calculators';
import { toJsDate } from '../utils/dateTimeUtils';
import { logAdminAction } from './auditLogger';

function sortByDateAndCheckInDesc(list) {
  return [...list].sort((a, b) => {
    const dCmp = (b.date || '').localeCompare(a.date || '');
    if (dCmp !== 0) return dCmp;
    const tA = toJsDate(a.checkInTime)?.getTime() || 0;
    const tB = toJsDate(b.checkInTime)?.getTime() || 0;
    return tB - tA;
  });
}

export function subscribeToLiveAttendance(dateStr, onData, onError) {
  if (!db) return () => {};
  return onSnapshot(
    query(collection(db, COLLECTIONS.ATTENDANCE), where('date', '==', dateStr)),
    (snap) => {
      const list = snap.docs.map((d) => ({ ...d.data(), attendanceId: d.id }));
      onData(sortByDateAndCheckInDesc(list));
    },
    (err) => onError?.(err?.message || 'Failed to subscribe to live attendance.')
  );
}

export function subscribeToAllAttendance(onData, onError) {
  if (!db) return () => {};
  return onSnapshot(
    collection(db, COLLECTIONS.ATTENDANCE),
    (snap) => {
      const list = snap.docs.map((d) => ({ ...d.data(), attendanceId: d.id }));
      onData(sortByDateAndCheckInDesc(list));
    },
    (err) => onError?.(err?.message || 'Failed to load attendance history.')
  );
}

export async function correctAttendanceRecord({
  attendanceId,
  newCheckInDate,
  newCheckOutDate,
  reason,
  adminUid = 'ADMIN',
  applicableHourlyRate,
  workType,
  workTypeLabel,
  projectName,
}) {
  if (!reason || !reason.trim()) {
    throw new Error('A mandatory explanation reason is required for attendance correction.');
  }
  if (!newCheckInDate || !newCheckOutDate) {
    throw new Error('Both check-in and check-out timestamps are required.');
  }
  if (newCheckInDate.getTime() >= newCheckOutDate.getTime()) {
    throw new Error('Check-out time must be after check-in time.');
  }

  const totalMinutes = calculateWorkingMinutes(newCheckInDate, newCheckOutDate);
  if (totalMinutes > 1440) {
    throw new Error('Shift duration cannot exceed 24 hours (1440 minutes) for a single date.');
  }

  const updatePayload = {
    checkInTime: Timestamp.fromDate(newCheckInDate),
    checkOutTime: Timestamp.fromDate(newCheckOutDate),
    totalMinutes,
    status: 'COMPLETED',
    isCorrected: true,
    correctionReason: reason.trim(),
    correctedBy: adminUid || 'ADMIN',
    correctedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (typeof applicableHourlyRate === 'number' && applicableHourlyRate > 0) {
    updatePayload.applicableHourlyRate = applicableHourlyRate;
  }
  if (workType) {
    updatePayload.workType = workType;
  }
  if (workTypeLabel) {
    updatePayload.workTypeLabel = workTypeLabel;
  }
  if (typeof projectName === 'string') {
    updatePayload.projectName = projectName.trim();
  }

  await updateDoc(doc(db, COLLECTIONS.ATTENDANCE, attendanceId), updatePayload);

  await logAdminAction(
    adminUid,
    'ATTENDANCE_CORRECTED',
    'ATTENDANCE',
    attendanceId,
    `Manually corrected attendance times (${totalMinutes} min). Reason: ${reason.trim()}`
  );

  return { totalMinutes };
}
