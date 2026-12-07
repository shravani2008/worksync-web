export const IST_ZONE = 'Asia/Kolkata';

const MONTH_NAMES = [
  'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
  'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER',
];

const SHORT_MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * Converts a Firestore Timestamp, Date, millis, or {seconds, nanoseconds} to a JS Date.
 */
export function toJsDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value.toDate === 'function') return value.toDate();
  if (typeof value.seconds === 'number') {
    return new Date(value.seconds * 1000 + Math.floor((value.nanoseconds || 0) / 1e6));
  }
  if (typeof value === 'number') return new Date(value);
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

/**
 * Returns today's date string (YYYY-MM-DD) strictly in Asia/Kolkata (+05:30).
 */
export function getTodayDateString(now = new Date()) {
  return formatDateString(now);
}

/**
 * Formats a Timestamp / Date as YYYY-MM-DD in Asia/Kolkata.
 */
export function formatDateString(value) {
  const date = toJsDate(value);
  if (!date) return 'N/A';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

/**
 * Formats a Timestamp / Date as "dd MMM yyyy" in Asia/Kolkata.
 */
export function formatDate(value) {
  const date = toJsDate(value);
  if (!date) return 'N/A';
  const iso = formatDateString(date);
  const [y, m, d] = iso.split('-');
  return `${d} ${SHORT_MONTH_NAMES[Number(m) - 1] || m} ${y}`;
}

/**
 * Formats a Timestamp / Date as "hh:mm AM/PM" in Asia/Kolkata.
 */
export function formatTime(value) {
  const date = toJsDate(value);
  if (!date) return '--:--';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: IST_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * Formats a Timestamp / Date as "dd MMM yyyy, hh:mm AM/PM" in Asia/Kolkata.
 */
export function formatDateTime(value) {
  const date = toJsDate(value);
  if (!date) return 'N/A';
  return `${formatDate(date)}, ${formatTime(date)}`;
}

/**
 * Builds a Date anchored to a YYYY-MM-DD string and HH:MM (24h) strictly in IST (+05:30).
 */
export function buildIstDateTime(dateStr, timeHHmm) {
  if (!dateStr || !timeHHmm) return null;
  const iso = `${dateStr}T${timeHHmm.length === 5 ? `${timeHHmm}:00` : timeHHmm}+05:30`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Extracts HH:mm (24-hour) string in IST for HTML <input type="time">.
 */
export function toIstTimeInputValue(value) {
  const date = toJsDate(value);
  if (!date) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === '24' ? '00' : map.hour;
  return `${hour}:${map.minute}`;
}

/**
 * Builds a JS Date representing 00:00:00 IST on YYYY-MM-DD (matching Android DateTimeUtils.fromLocalDate).
 */
export function fromIstDateString(dateStr) {
  if (!dateStr) return null;
  const d = new Date(`${dateStr}T00:00:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function calculateMinutesBetween(start, end) {
  const s = toJsDate(start);
  const e = toJsDate(end);
  if (!s || !e) return 0;
  const mins = Math.floor((e.getTime() - s.getTime()) / 60000);
  return Math.max(0, mins);
}

export function formatDuration(minutes) {
  if (!minutes || minutes <= 0) return '0 min';
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  if (hrs === 0) return `${rem} min`;
  if (rem === 0) return `${hrs}h`;
  return `${hrs}h ${rem}m`;
}

export function calculateMonthsBetween(start, end) {
  const sStr = formatDateString(start);
  const eStr = formatDateString(end);
  if (sStr === 'N/A' || eStr === 'N/A') return 0;
  const [sy, sm, sd] = sStr.split('-').map(Number);
  const [ey, em, ed] = eStr.split('-').map(Number);
  let months = (ey - sy) * 12 + (em - sm);
  if (ed < sd) months -= 1;
  return Math.max(0, months);
}

export function getMonthName(month) {
  if (month < 1 || month > 12) return '';
  return MONTH_NAMES[month - 1];
}

export function getCurrentIstYearMonth() {
  const iso = getTodayDateString();
  const [y, m] = iso.split('-').map(Number);
  return { year: y, month: m };
}

export function getMonthDateRange(year, month) {
  const mm = String(month).padStart(2, '0');
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    monthStart: `${year}-${mm}-01`,
    monthEnd: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

/**
 * Formats a Date into Indian Standard Time (Asia/Kolkata) display strings
 * for the dashboard header clock, regardless of host/browser timezone.
 */
export function formatIstLiveClock(value = new Date()) {
  const date = toJsDate(value) || new Date();
  const dateParts = new Intl.DateTimeFormat('en-US', {
    timeZone: IST_ZONE,
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).formatToParts(date);
  const dMap = Object.fromEntries(dateParts.map((p) => [p.type, p.value]));

  const timeParts = new Intl.DateTimeFormat('en-US', {
    timeZone: IST_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).formatToParts(date);
  const tMap = Object.fromEntries(timeParts.map((p) => [p.type, p.value]));

  return {
    dateLabel: `${dMap.weekday}, ${dMap.day} ${dMap.month} ${dMap.year}`,
    shortDateLabel: `${dMap.day} ${dMap.month?.slice(0, 3)} ${dMap.year}`,
    timeLabel: `${tMap.hour}:${tMap.minute}:${tMap.second} ${String(tMap.dayPeriod || '').toUpperCase()} IST`,
  };
}
