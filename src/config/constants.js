export const COLLECTIONS = {
  USERS: 'users',
  INTERNS: 'interns',
  DEPARTMENTS: 'departments',
  QR_SESSIONS: 'qr_sessions',
  ATTENDANCE: 'attendance',
  LEAVE_REQUESTS: 'leave_requests',
  PAYROLL: 'payroll',
  HOLIDAYS: 'holidays',
  AUDIT_LOGS: 'audit_logs',
  SETTINGS: 'app_settings',
};

export const DOC_GLOBAL_SETTINGS = 'global';

export const AUTHORIZED_ADMIN_EMAILS = [
  'coo@samiti.org',
  '08shravanipatil@gmail.com',
];

export const PRIMARY_ADMIN_EMAIL = 'coo@samiti.org';

export const DEFAULTS = {
  HOURLY_RATE: 70.0,
  CURRENCY: '₹',
  QR_SESSION_VALIDITY_SECONDS: 45,
  DEFAULT_PAID_LEAVES_PER_MONTH: 0,
  DEFAULT_EMERGENCY_LEAVES_PER_MONTH: 1,
};

export const WORK_TYPE_OPTIONS = [
  {
    key: 'NO_WORK_TODAY',
    label: 'No Work Today — ₹50/hr',
    shortLabel: 'No Work Today',
    hourlyRate: 50,
    externalProject: false,
  },
  {
    key: 'SAMITI_WORK',
    label: 'Samiti Work (Regular) — ₹70/hr',
    shortLabel: 'Samiti Work',
    hourlyRate: 70,
    externalProject: false,
  },
  {
    key: 'OUTSIDE_SAMITI_80',
    label: 'Outside Samiti Project — ₹80/hr',
    shortLabel: 'Outside Samiti (₹80/hr)',
    hourlyRate: 80,
    externalProject: true,
  },
  {
    key: 'OUTSIDE_SAMITI_90',
    label: 'Outside Samiti Project — ₹90/hr',
    shortLabel: 'Outside Samiti (₹90/hr)',
    hourlyRate: 90,
    externalProject: true,
  },
  {
    key: 'OUTSIDE_SAMITI_100',
    label: 'Outside Samiti Project — ₹100/hr',
    shortLabel: 'Outside Samiti (₹100/hr)',
    hourlyRate: 100,
    externalProject: true,
    customRate: false,
  },
  {
    key: 'OUTSIDE_SAMITI_CUSTOM',
    label: 'Outside Samiti Project — Other (Custom Price ₹/hr)',
    shortLabel: 'Outside Samiti Project',
    hourlyRate: 0,
    externalProject: true,
    customRate: true,
  },
];

export const INTERN_STATUSES = ['ACTIVE', 'INACTIVE', 'COMPLETED', 'SUSPENDED'];
export const LEAVE_TYPES = ['UNPAID', 'EMERGENCY']; // Paid leave intentionally removed
export const LEAVE_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'];
export const ATTENDANCE_STATUSES = ['NOT_CHECKED_IN', 'CHECKED_IN', 'COMPLETED', 'INCOMPLETE', 'CORRECTION_PENDING'];
export const PAYROLL_STATUSES = ['DRAFT', 'PENDING_APPROVAL', 'PENDING_ADMIN_REVIEW', 'APPROVED', 'PAID', 'ADJUSTED'];

export const DEFAULT_DEPARTMENTS = [
  { departmentId: 'dept_dm', name: 'Digital Marketing & Social Media', code: 'DM' },
  { departmentId: 'dept_gd', name: 'Graphic Design & Video Editing', code: 'GD' },
  { departmentId: 'dept_cw', name: 'Content Writing & Research', code: 'CW' },
  { departmentId: 'dept_se', name: 'Web & Software Development', code: 'SE' },
  { departmentId: 'dept_pd', name: 'Product & UI/UX Design', code: 'PD' },
  { departmentId: 'dept_hr', name: 'Operations & Coordination', code: 'OP' },
];

export function isAuthorizedAdminEmail(email) {
  if (!email) return false;
  return AUTHORIZED_ADMIN_EMAILS.includes(String(email).trim().toLowerCase());
}
