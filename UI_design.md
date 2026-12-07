# WORKSYNC — Preview 01 UI Design & Integration Specification

## 1. Purpose
This document defines the exact integration of the approved **Preview 01 (Hallmark Cobalt App Screen)** frontend design into the production **WORKSYNC Web Admin Portal** (`F:\Work_Sync_Samiti`), preserving **100%** of existing Firebase Auth, Firestore listeners/mutations, domain calculators, QR cryptography, payroll processing, leave transactions, exports, and audit logging.

---

## 2. Visual System (Approved Preview 01 — Hallmark Cobalt)
- **Theme Tokens (`src/tokens.css`) & Base Rules (`src/base.css`)**:
  - **Paper & Surfaces**: `--color-paper` (cool near-white), `--color-paper-2` (table headers / filter wells), `--color-paper-3`, `--color-key-face`, `--color-rule` / `--color-rule-2` (`1px` structural hairlines).
  - **Ink & Contrast**: `--color-ink`, `--color-ink-2`, `--color-muted`.
  - **Executive Graphite Shell**: `--color-graphite`, `--color-graphite-2`, `--color-graphite-ink`, `--color-graphite-muted` used for the navigation sidebar and login header band.
  - **Cobalt Signal & Semantics**: `--color-accent`, `--color-accent-deep`, `--color-accent-edge`, `--color-accent-wash`, `--color-accent-ink`, `--color-focus`, `--color-success`, `--color-error`.
  - **Typography**: `Familjen Grotesk` (display headings, buttons, table heads), `IBM Plex Sans` (body copy & inputs), `JetBrains Mono` (`tabular-nums` IDs, dates, durations, INR amounts, QR hashes).
  - **Controls & Surfaces**:
    - Keycap buttons (`.ws-key`, `.ws-key-primary`, `.ws-key-danger`) with crisp bottom edge and tactile press state.
    - Single-level containers (`.ws-surface`, `.ws-cut`, `.ws-well`) with no nested bordered cards.
    - Sentence-case, untracked table headings and labels (`.ws-table`).
    - Icon + text status pills (`StatusBadge.jsx`) with 1px hairline borders.
    - `overflow-x: clip` on `html`/`body`, `:focus-visible` outlines, and `prefers-reduced-motion` compliance.

---

## 3. Complete Feature Mapping (Existing WORKSYNC → Preview 01 UI)

Every existing route, action, and modal in `src/App.jsx` and `src/components/AdminLayout.jsx` is mapped into the Preview 01 design without removing or altering any business logic:

| Existing Module / Route | Preview 01 Surface & Layout | Preserved Functionality & Wiring |
|---|---|---|
| **Login** (`/login`, `LoginPage.jsx`) | Cobalt `.ws-cut` split card (graphite header + key-face form) | `signInEmail`, `signInGoogle`, `resetPassword` modal, `isFirebaseConfigured` warning, unauthorized email rejection, Windows-style **press-and-hold** password reveal eye button |
| **App Shell** (`AdminLayout.jsx`) | Fixed `h-screen` shell: graphite collapsible sidebar + `key-face` top header + independent `<main>` vertical scroll | All 4 `NAV_GROUPS` (**Overview / QR / Live / History**, **Digital Team / Enroll / Leaves**, **Payroll / Holidays / Reports**, **Audit Logs**), live `onSnapshot` pending leave badge & toast alert banner, desktop & mobile hamburger toggle (`aria-expanded` synced), mobile backdrop + `Escape` + body scroll lock, **Real-Time IST Header Clock** (`IstLiveClock`), **System Settings + Test DB Connection** modal (`runDatabaseHealthCheck`), **Sign Out** modal |
| **Dashboard Overview** (`/dashboard`, `DashboardPage.jsx`) | Hairline-divided 5-metric stat strip (`.ws-surface`) + Quick Administrative Actions keycap grid + direct navigation | Live `onSnapshot` stats: Total Interns, Checked In Today, Pending Leaves, Month Hours, Month Stipend; Quick Actions for **Generate Entry QR**, **Generate Exit QR**, **Payroll Control**, **Reports & Exports** |
| **QR Attendance Kiosk** (`/qr-kiosk`, `QrKioskPage.jsx`) | Cobalt `.ws-surface` 2-column layout: left live QR kiosk with `ENTRY`/`EXIT` keycap switch, countdown bar, scanned user IDs, Force Refresh & Revoke; right live session monitor | 45s auto-rotation, `createDynamicQRSession`, `subscribeToQRSession`, `subscribeToRecentQRSessions`, `markSessionExpiredIfActive`, `revokeQRSession` modal, cross-platform Web + Android session sync |
| **Live & Historical Attendance** (`/attendance/live`, `/attendance/history`, `AttendancePage.jsx`) | `.ws-surface` filter bar + `.ws-table` full-width attendance table + Preview 01 styled Correction Modal | `subscribeToLiveAttendance`, `subscribeToAllAttendance`, `isMissedCheckout` (`>= 12h` warning), date/status/search filters, `correctAttendanceRecord` modal with Check-In/Out IST times, `WORK_TYPE_OPTIONS` (`₹50`–`₹100`), optional project name, mandatory reason |
| **Team Directory** (`/interns`, `TeamDirectoryPage.jsx`) | `.ws-surface` search + status filter pills + `.ws-table` Student List (**Rate column visually removed**) | `subscribeToInterns`, search across name/ID/dept/emails/mobile, status filter, click-to-view & Edit buttons |
| **Enroll / Edit Student** (`/interns/new`, `/interns/:internId/edit`, `InternFormPage.jsx`) | `.ws-surface` structured form (**no manual Hourly Rate input**, **Department `Other` custom text box**) | `getDepartments`, `generateNextEnrollmentId` (`DTE01+`), duplicate primary/alternate email validation, IST date parsing, `saveIntern`, silent `hourlyRate` preservation (`70` default / existing rate retained) |
| **Student Profile** (`/interns/:internId`, `InternDetailPage.jsx`) | `.ws-surface` profile header + Details & Terms grid + action keycaps + confirmation modals (**no Rate display/modal**) | `subscribeToInternById`, `updateInternStatus` (`ACTIVE`/`INACTIVE`/`COMPLETED`), `deleteInternAndRevokeAccess` |
| **Leave Approvals** (`/leaves`, `LeaveApprovalsPage.jsx`) | `.ws-surface` tab/filter bar + hairline-separated leave cards + Approve/Reject modals | `subscribeToAdminLeaves`, `UNPAID` & `EMERGENCY` type filters, `reviewLeaveRequest` Firestore transaction (emergency leave balance deduction + mandatory rejection remarks) |
| **Holiday Calendar** (`/holidays`, `HolidaysPage.jsx`) | `.ws-surface` header action + hairline holiday list + Add/Delete modals | `subscribeToHolidays`, `addCompanyHoliday`, `deleteCompanyHoliday` |
| **Payroll Control** (`/payroll`, `PayrollPage.jsx`) | `.ws-surface` filter bar (Search + Month/Year `<` `>` stepper + `From`/`To` date range + Reset) + hairline 3-stat summary + `.ws-table` + Approve/Adjust/Pay modals | `subscribeToMonthlyPayroll(ym.year, ym.month)`, `generateMonthlyPayrollBatch`, `approvePayrollSlip`, `applyPayrollAdjustment`, `recordPayrollPayment` (UTR), `generateIndividualPayslipPdf`, zero-hour `Eff. Rate` protection (`getDisplayPayrollRate`), rate anomaly blocking |
| **Reports & Exports** (`/reports`, `ReportsPage.jsx`) | `.ws-surface` dataset/period/export toolbar + Cobalt department hours bar chart + `.ws-table` preview | `exportAttendanceToXlsx`, `exportAttendanceToCsv`, `generateAttendanceReportPdf`, `exportPayrollToXlsx`, `exportPayrollToCsv`, `generatePayrollSummaryReportPdf`, `getDisplayPayrollRate` (shows `—` instead of `₹70` on 0-hour rows) |
| **Activity History (Audit)** (`/audit-logs`, `AuditLogsPage.jsx`) | `.ws-surface` filter bar + hairline audit log feed | `subscribeToAuditLogs(250)`, search + action dropdown + IST date filter |

---

## 4. Non-Modification Guarantees
- **Unchanged Directories / Files**: `src/config/*`, `src/context/*`, `src/domain/*`, `src/services/*`, `src/utils/*`, `firebase.json`, `.firebaserc`, `.env.local`, `package.json`.
- **No Duplicate App**: All UI updates are applied directly inside `F:\Work_Sync_Samiti`.
