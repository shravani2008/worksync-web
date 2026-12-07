import { calculateMinutesBetween, formatDateString, IST_ZONE, toJsDate } from '../utils/dateTimeUtils.js';
import { WORK_TYPE_OPTIONS } from '../config/constants.js';

// =====================================================================
// 1. QRCryptoEngine (Exact mirror of QRCryptoEngine.java)
// =====================================================================
export function generateSecureToken() {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(input) {
  const data = new TextEncoder().encode(String(input));
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function buildQRPayload(sessionId, rawToken, action) {
  return `worksync://attendance?sessionId=${sessionId}&token=${rawToken}&action=${action}`;
}

// =====================================================================
// 2. EnrollmentIdGenerator (Exact mirror of EnrollmentIdGenerator.java)
// =====================================================================
export function formatEnrollmentId(sequence, _year) {
  const seq = sequence < 1 ? 1 : Number(sequence);
  return `DTE${String(seq).padStart(2, '0')}`;
}

export function isValidEnrollmentId(id) {
  if (!id) return false;
  return /^DTE\d{2,}$/.test(String(id).trim());
}

export function extractDteSequenceNumber(id) {
  if (!id) return 0;
  const match = /^DTE(\d+)$/i.exec(String(id).trim());
  return match ? Number(match[1]) : 0;
}

// =====================================================================
// 3. WorkingHoursCalculator (Exact mirror of WorkingHoursCalculator.java)
// =====================================================================
export const WORKING_HOURS_POLICY = {
  FULL_DAY_MINUTES_THRESHOLD: 480,
  HALF_DAY_MINUTES_THRESHOLD: 240,
  MISSED_CHECKOUT_ELAPSED_MINUTES: 720,
};

export function roundToTwoDecimals(value) {
  if (!Number.isFinite(value)) return 0.0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateWorkingMinutes(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;
  return calculateMinutesBetween(checkIn, checkOut);
}

export function calculateWorkingHours(approvedMinutes) {
  if (!approvedMinutes || approvedMinutes <= 0) return 0.0;
  return roundToTwoDecimals(approvedMinutes / 60.0);
}

export function getShiftClassification(totalMinutes) {
  if (totalMinutes >= WORKING_HOURS_POLICY.FULL_DAY_MINUTES_THRESHOLD) return 'FULL_DAY';
  if (totalMinutes >= WORKING_HOURS_POLICY.HALF_DAY_MINUTES_THRESHOLD) return 'HALF_DAY';
  return 'SHORT_SHIFT';
}

export function isMissedCheckout(record, currentTime = new Date()) {
  if (!record || !record.checkInTime || record.checkOutTime) return false;
  const elapsed = calculateMinutesBetween(record.checkInTime, currentTime);
  return elapsed >= WORKING_HOURS_POLICY.MISSED_CHECKOUT_ELAPSED_MINUTES;
}

// =====================================================================
// 4. PayrollCalculator (Exact mirror of PayrollCalculator.java)
// =====================================================================
export function calculateGrossEarnings(workingHours, hourlyRate) {
  if (!workingHours || workingHours <= 0 || !hourlyRate || hourlyRate <= 0) return 0.0;
  return roundToTwoDecimals(workingHours * hourlyRate);
}

export function calculateMonthlyPayment(totalWorkingHours, applicableHourlyRate) {
  return calculateGrossEarnings(totalWorkingHours, applicableHourlyRate);
}

export function calculateAverageDailyHours(totalWorkingHours, totalAttendanceDays) {
  if (!totalWorkingHours || totalWorkingHours <= 0 || !totalAttendanceDays || totalAttendanceDays <= 0) {
    return 0.0;
  }
  return roundToTwoDecimals(totalWorkingHours / totalAttendanceDays);
}

export function calculateFinalPayable(grossEarnings, adjustments = 0) {
  const total = (Number(grossEarnings) || 0) + (Number(adjustments) || 0);
  if (total < 0) return 0.0;
  return roundToTwoDecimals(total);
}

export function generatePayrollId(internId, year, month) {
  if (!internId || !String(internId).trim()) {
    throw new Error('Intern ID cannot be empty');
  }
  return `${String(internId).trim()}_${String(year).padStart(4, '0')}_${String(month).padStart(2, '0')}`;
}

export function isPayrollFinalized(status) {
  return status === 'APPROVED' || status === 'PAID';
}

export function calculateHistoricalEarnings(records) {
  if (!Array.isArray(records) || records.length === 0) return 0.0;
  let total = 0.0;
  for (const rec of records) {
    if (rec && rec.totalMinutes > 0 && rec.applicableHourlyRate > 0) {
      total += (rec.totalMinutes / 60.0) * rec.applicableHourlyRate;
    }
  }
  return roundToTwoDecimals(total);
}

export function hasRateAnomalies(records) {
  if (!Array.isArray(records) || records.length === 0) return false;
  return records.some((rec) => rec && rec.totalMinutes > 0 && !(rec.applicableHourlyRate > 0));
}

export function resolveWorkTypeOption(workTypeKey, rate) {
  if (workTypeKey) {
    const byKey = WORK_TYPE_OPTIONS.find(
      (opt) => opt.key.toUpperCase() === String(workTypeKey).trim().toUpperCase()
    );
    if (byKey) return byKey;
  }
  const numRate = Number(rate);
  const byRate = WORK_TYPE_OPTIONS.find((opt) => !opt.customRate && Math.abs(opt.hourlyRate - numRate) < 0.01);
  if (byRate) return byRate;
  if (numRate > 0) {
    return WORK_TYPE_OPTIONS.find((opt) => opt.customRate) || WORK_TYPE_OPTIONS[1];
  }
  return WORK_TYPE_OPTIONS[1]; // Default SAMITI_WORK (₹70/hr)
}

export function formatWorkTypeSummary(record) {
  if (!record) return 'Samiti Work (₹70/hr)';
  const opt = resolveWorkTypeOption(record.workType, record.applicableHourlyRate);
  const rate = Number(record.applicableHourlyRate || opt.hourlyRate || 70);
  const label = (record.workTypeLabel || opt.shortLabel || 'Samiti Work').trim();
  const base = label.includes('₹') ? label : `${label} (₹${Math.round(rate)}/hr)`;
  return record.projectName && String(record.projectName).trim()
    ? `${base} • ${String(record.projectName).trim()}`
    : base;
}

export function calculateEffectiveHourlyRate(grossEarnings, totalHours) {
  if (totalHours > 0 && grossEarnings > 0) {
    return roundToTwoDecimals(grossEarnings / totalHours);
  }
  return 0.0;
}

export function getDisplayPayrollRate(record) {
  const hours = Number(record?.totalWorkingHours || 0);
  const gross = Number(record?.grossEarnings || 0);
  if (hours <= 0) return null;
  if (gross > 0) return roundToTwoDecimals(gross / hours);
  const stored = Number(record?.hourlyRate || 0);
  return stored > 0 ? roundToTwoDecimals(stored) : null;
}

export function buildRateBreakdown(records) {
  if (!Array.isArray(records) || records.length === 0) return '';
  const minutesByRate = new Map();
  for (const rec of records) {
    if (rec && rec.totalMinutes > 0 && rec.applicableHourlyRate > 0) {
      const rateKey = roundToTwoDecimals(Number(rec.applicableHourlyRate));
      minutesByRate.set(rateKey, (minutesByRate.get(rateKey) || 0) + Number(rec.totalMinutes));
    }
  }
  if (minutesByRate.size === 0) return '';
  const sortedRates = Array.from(minutesByRate.keys()).sort((a, b) => a - b);
  return sortedRates
    .map((rate) => {
      const hrs = roundToTwoDecimals(minutesByRate.get(rate) / 60.0).toFixed(1);
      const opt = WORK_TYPE_OPTIONS.find((o) => Math.abs(o.hourlyRate - rate) < 0.01);
      if (!opt) return `₹${Math.round(rate)}/hr: ${hrs}h`;
      const lbl = opt.shortLabel.includes('₹')
        ? opt.shortLabel
        : `${opt.shortLabel} ₹${Math.round(rate)}/hr`;
      return `${lbl}: ${hrs}h`;
    })
    .join(' • ');
}

// =====================================================================
// 5. LeavePolicyValidator (UNPAID & EMERGENCY only — No Paid Leave)
// =====================================================================
export function calculateLeaveWorkingDays(startDate, endDate, holidayDates = []) {
  const s = toJsDate(startDate);
  const e = toJsDate(endDate);
  if (!s || !e || s.getTime() > e.getTime()) return 0;

  const startIso = formatDateString(s);
  const endIso = formatDateString(e);
  let cursor = new Date(`${startIso}T00:00:00+05:30`);
  const endLimit = new Date(`${endIso}T00:00:00+05:30`);
  let workingDays = 0;

  while (cursor.getTime() <= endLimit.getTime()) {
    const weekday = new Intl.DateTimeFormat('en-US', { timeZone: IST_ZONE, weekday: 'short' }).format(cursor);
    const iso = formatDateString(cursor);
    if (weekday !== 'Sun' && !holidayDates.includes(iso)) {
      workingDays++;
    }
    cursor = new Date(cursor.getTime() + 86400000);
  }
  return workingDays;
}
