import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQRPayload,
  buildRateBreakdown,
  calculateAverageDailyHours,
  calculateEffectiveHourlyRate,
  calculateFinalPayable,
  calculateGrossEarnings,
  calculateHistoricalEarnings,
  calculateLeaveWorkingDays,
  calculateWorkingHours,
  extractDteSequenceNumber,
  formatEnrollmentId,
  formatWorkTypeSummary,
  generatePayrollId,
  generateSecureToken,
  getDisplayPayrollRate,
  getShiftClassification,
  hasRateAnomalies,
  isMissedCheckout,
  isPayrollFinalized,
  isValidEnrollmentId,
  resolveWorkTypeOption,
  sha256Hex,
} from '../../domain/calculators.js';
import {
  buildIstDateTime,
  formatDateString,
  formatDuration,
  formatIstLiveClock,
  getMonthDateRange,
} from '../dateTimeUtils.js';
import { buildFormattedXlsx } from '../xlsxBuilder.js';

test('QRCryptoEngine generates 64-char hex tokens, SHA-256 hashes, and exact Android URL payloads', async () => {
  const token = generateSecureToken();
  assert.equal(token.length, 64);
  const hash = await sha256Hex(token);
  assert.equal(hash.length, 64);
  const payload = buildQRPayload('sess-1', token, 'ENTRY');
  assert.equal(payload, `worksync://attendance?sessionId=sess-1&token=${token}&action=ENTRY`);
});

test('EnrollmentIdGenerator formats and validates DTE01+ IDs', () => {
  assert.equal(formatEnrollmentId(1, 2026), 'DTE01');
  assert.equal(formatEnrollmentId(42, 2026), 'DTE42');
  assert.equal(formatEnrollmentId(100, 2026), 'DTE100');
  assert.equal(isValidEnrollmentId('DTE01'), true);
  assert.equal(isValidEnrollmentId('DTE100'), true);
  assert.equal(isValidEnrollmentId('INVALID'), false);
  assert.equal(extractDteSequenceNumber('DTE01'), 1);
  assert.equal(extractDteSequenceNumber('dte15'), 15);
  assert.equal(extractDteSequenceNumber('WS-2026-0001'), 0);
});

test('WorkingHoursCalculator classifies shifts and detects missed checkouts (>=12h)', () => {
  assert.equal(calculateWorkingHours(150), 2.5);
  assert.equal(calculateWorkingHours(45), 0.75);
  assert.equal(getShiftClassification(480), 'FULL_DAY');
  assert.equal(getShiftClassification(240), 'HALF_DAY');
  assert.equal(getShiftClassification(120), 'SHORT_SHIFT');

  const checkIn = new Date('2026-12-05T09:00:00+05:30');
  const after12h = new Date('2026-12-05T21:05:00+05:30');
  const after6h = new Date('2026-12-05T15:00:00+05:30');
  assert.equal(isMissedCheckout({ checkInTime: checkIn, checkOutTime: null }, after12h), true);
  assert.equal(isMissedCheckout({ checkInTime: checkIn, checkOutTime: null }, after6h), false);
});

test('PayrollCalculator calculates historical earnings, averages, and anomaly protections', () => {
  assert.equal(calculateGrossEarnings(80.5, 70), 5635);
  assert.equal(calculateFinalPayable(7000, -200), 6800);
  assert.equal(calculateFinalPayable(500, -800), 0);
  assert.equal(generatePayrollId('WS-2026-0001', 2026, 11), 'WS-2026-0001_2026_11');
  assert.equal(calculateAverageDailyHours(160, 20), 8);
  assert.equal(calculateAverageDailyHours(110, 15), 7.33);
  assert.equal(calculateAverageDailyHours(50, 0), 0);

  assert.equal(isPayrollFinalized('APPROVED'), true);
  assert.equal(isPayrollFinalized('PAID'), true);
  assert.equal(isPayrollFinalized('PENDING_ADMIN_REVIEW'), false);

  const records = [
    { totalMinutes: 480, applicableHourlyRate: 50 },
    { totalMinutes: 480, applicableHourlyRate: 70 },
  ];
  assert.equal(hasRateAnomalies(records), false);
  assert.equal(calculateHistoricalEarnings(records), 960);

  const anomalyRecords = [
    { totalMinutes: 480, applicableHourlyRate: 70 },
    { totalMinutes: 480, applicableHourlyRate: 0 },
  ];
  assert.equal(hasRateAnomalies(anomalyRecords), true);
  assert.equal(calculateHistoricalEarnings(anomalyRecords), 560);
});

test('LeavePolicyValidator excludes Sundays and official holidays in Asia/Kolkata IST', () => {
  // 2026-11-27 (Fri) to 2026-11-30 (Mon) -> Sun 29th excluded = 3 working days
  const start = buildIstDateTime('2026-11-27', '00:00');
  const end = buildIstDateTime('2026-11-30', '00:00');
  assert.equal(calculateLeaveWorkingDays(start, end, []), 3);
  assert.equal(calculateLeaveWorkingDays(start, end, ['2026-11-30']), 2);
});

test('DateTimeUtils enforces Asia/Kolkata IST formatting and durations', () => {
  const istEvening = new Date('2026-12-05T23:30:00+05:30');
  assert.equal(formatDateString(istEvening), '2026-12-05');
  assert.equal(formatDuration(150), '2h 30m');
  assert.deepEqual(getMonthDateRange(2026, 2), {
    monthStart: '2026-02-01',
    monthEnd: '2026-02-28',
  });
});

test('xlsxBuilder produces valid ZIP bytes and auto-fits column widths without clipping', () => {
  const headers = ['Student Name', 'Department', 'Total Days Worked', 'Average Hours / Day', 'Net Payable (₹)'];
  const rows = [
    ['Shravani Patil (WS-2026-0001)', 'Digital Marketing & Social Media', 22, 7.25, 11165.5],
  ];
  const { bytes, columnWidths } = buildFormattedXlsx({
    sheetName: 'Payroll Statement',
    title: 'WORKSYNC Test Statement',
    headers,
    rows,
    numericCols: [2, 3, 4],
    totalsRow: ['TOTAL', '1 Students', 22, 7.25, 11165.5],
  });

  // PKZIP local header magic signature PK\x03\x04
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);
  // Every column width must comfortably exceed its longest header/value length
  assert.ok(columnWidths[0] >= 'Shravani Patil (WS-2026-0001)'.length + 5);
  assert.ok(columnWidths[1] >= 'Digital Marketing & Social Media'.length + 5);
  assert.ok(columnWidths[2] >= 'Total Days Worked'.length + 5);
});

test('Daily WorkType tiers (₹50/70/80/90/100) calculate weighted monthly payroll cleanly', () => {
  const mixedRecords = [
    { totalMinutes: 240, applicableHourlyRate: 50, workType: 'NO_WORK_TODAY' }, // 4h * 50 = 200
    { totalMinutes: 480, applicableHourlyRate: 70, workType: 'SAMITI_WORK' }, // 8h * 70 = 560
    { totalMinutes: 180, applicableHourlyRate: 80, workType: 'OUTSIDE_SAMITI_80' }, // 3h * 80 = 240
    { totalMinutes: 300, applicableHourlyRate: 90, workType: 'OUTSIDE_SAMITI_90' }, // 5h * 90 = 450
    { totalMinutes: 120, applicableHourlyRate: 100, workType: 'OUTSIDE_SAMITI_100', projectName: 'Event' }, // 2h * 100 = 200
  ];
  const gross = calculateHistoricalEarnings(mixedRecords);
  assert.equal(gross, 1650);
  assert.equal(calculateEffectiveHourlyRate(gross, 22), 75);
  assert.equal(calculateEffectiveHourlyRate(0, 0), 0);
  assert.equal(getDisplayPayrollRate({ totalWorkingHours: 0, grossEarnings: 0, hourlyRate: 70 }), null);
  assert.equal(getDisplayPayrollRate({ totalWorkingHours: 22, grossEarnings: 1650, hourlyRate: 70 }), 75);
  const breakdown = buildRateBreakdown(mixedRecords);
  assert.ok(breakdown.includes('No Work Today ₹50/hr: 4.0h'));
  assert.ok(breakdown.includes('Samiti Work ₹70/hr: 8.0h'));
  assert.ok(breakdown.includes('Outside Samiti (₹100/hr): 2.0h'));
  assert.equal(resolveWorkTypeOption('OUTSIDE_SAMITI_90').hourlyRate, 90);
  assert.equal(formatWorkTypeSummary(mixedRecords[4]), 'Outside Samiti (₹100/hr) • Event');

  // Custom > ₹100 Outside Samiti work type
  const customOpt = resolveWorkTypeOption(null, 150);
  assert.equal(customOpt.key, 'OUTSIDE_SAMITI_CUSTOM');
  assert.equal(customOpt.customRate, true);
  assert.equal(
    formatWorkTypeSummary({
      workType: 'OUTSIDE_SAMITI_CUSTOM',
      applicableHourlyRate: 150,
      projectName: 'Special Drive',
    }),
    'Outside Samiti Project (₹150/hr) • Special Drive',
  );
});

test('formatIstLiveClock renders Asia/Kolkata date and 12-hour IST time accurately', () => {
  // 2026-12-07T11:00:25Z == 2026-12-07 04:30:25 PM IST (Monday)
  const utcInstant = new Date('2026-12-07T11:00:25.000Z');
  const formatted = formatIstLiveClock(utcInstant);
  assert.equal(formatted.dateLabel, 'Monday, 07 December 2026');
  assert.equal(formatted.shortDateLabel, '07 Dec 2026');
  assert.equal(formatted.timeLabel, '04:30:25 PM IST');

  // Midnight boundary in IST: 2026-12-07T18:30:05Z == 2026-12-08 12:00:05 AM IST (Tuesday)
  const istMidnight = new Date('2026-12-07T18:30:05.000Z');
  const midnightFormatted = formatIstLiveClock(istMidnight);
  assert.equal(midnightFormatted.dateLabel, 'Tuesday, 08 December 2026');
  assert.equal(midnightFormatted.timeLabel, '12:00:05 AM IST');
});
