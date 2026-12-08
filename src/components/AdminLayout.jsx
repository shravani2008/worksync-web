import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  QrCode,
  Clock,
  History,
  Users,
  UserPlus,
  CalendarCheck,
  Wallet,
  CalendarDays,
  FileBarChart2,
  ShieldCheck,
  Settings,
  LogOut,
  Bell,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Database,
  CheckCircle2,
  AlertCircle,
  Sun,
  Moon,
} from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { runDatabaseHealthCheck } from '../services/authService';
import { formatIstLiveClock } from '../utils/dateTimeUtils';
import { useThemePreference } from '../utils/themeUtils';
import BrandWordmark from './BrandWordmark';
import Modal from './Modal';

function IstLiveClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const { dateLabel, shortDateLabel, timeLabel } = formatIstLiveClock(now);

  return (
    <div
      className="flex items-center gap-2 rounded-input border border-rule bg-paper-2 px-3 py-1.5 text-left"
      aria-label={`Indian Standard Time: ${dateLabel}, ${timeLabel}`}
    >
      <Clock className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
      <div className="leading-tight">
        <div className="hidden md:block text-xs text-muted whitespace-nowrap">
          {dateLabel}
        </div>
        <div className="md:hidden text-xs text-muted whitespace-nowrap">
          {shortDateLabel}
        </div>
        <div className="text-xs font-medium ws-mono-num text-ink whitespace-nowrap">
          {timeLabel}
        </div>
      </div>
    </div>
  );
}

const NAV_GROUPS = [
  {
    title: null,
    items: [
      { to: '/dashboard', label: 'Dashboard overview', icon: LayoutDashboard },
      { to: '/qr-kiosk', label: 'QR attendance kiosk', icon: QrCode },
      { to: '/attendance/live', label: 'Live attendance', icon: Clock },
      { to: '/attendance/history', label: 'Attendance history', icon: History },
    ],
  },
  {
    title: 'Digital team',
    items: [
      { to: '/interns', label: 'Team intern', icon: Users },
      { to: '/interns/new', label: 'Enroll new student', icon: UserPlus },
      { to: '/leaves', label: 'Leave approvals', icon: CalendarCheck, badgeKey: 'pendingLeaves' },
    ],
  },
  {
    title: 'Finance and operations',
    items: [
      { to: '/payroll', label: 'Payroll control', icon: Wallet },
      { to: '/holidays', label: 'Holiday calendar', icon: CalendarDays },
      { to: '/reports', label: 'Reports and exports', icon: FileBarChart2 },
    ],
  },
  {
    title: 'Governance',
    items: [
      { to: '/audit-logs', label: 'Activity history', icon: ShieldCheck },
    ],
  },
];

export default function AdminLayout() {
  const { adminUser, signOut } = useAuth();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useThemePreference();
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [pendingLeaveCount, setPendingLeaveCount] = useState(0);
  const [liveAlert, setLiveAlert] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthResult, setHealthResult] = useState(null);
  const [healthError, setHealthError] = useState('');

  const knownPendingIdsRef = useRef(new Set());
  const seededRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e) => {
      setIsDesktop(e.matches);
      if (e.matches) setSidebarOpen(false);
    };
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!db) return;
    const unsub = onSnapshot(
      query(collection(db, COLLECTIONS.LEAVE_REQUESTS), where('status', '==', 'PENDING')),
      (snap) => {
        setPendingLeaveCount(snap.size);
        if (!seededRef.current) {
          snap.docs.forEach((d) => knownPendingIdsRef.current.add(d.id));
          seededRef.current = true;
          return;
        }
        snap.docs.forEach((d) => {
          if (!knownPendingIdsRef.current.has(d.id)) {
            knownPendingIdsRef.current.add(d.id);
            const data = d.data();
            setLiveAlert({
              title: `New leave request: ${data.internName || 'Student'}`,
              message: data.reason || 'Click Review to inspect pending leave.',
            });
          }
        });
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [sidebarOpen]);

  const handleHealthCheck = async () => {
    setHealthLoading(true);
    setHealthError('');
    setHealthResult(null);
    try {
      const res = await runDatabaseHealthCheck();
      setHealthResult(res);
    } catch (err) {
      setHealthError(err?.message || 'Database check failed.');
    } finally {
      setHealthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col ws-graphite border-r border-graphite-2">
      <div className="border-b border-graphite-2 px-4 py-3">
        <div className="flex items-start justify-between gap-2">
          <BrandWordmark variant="sidebar" />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden rounded-input p-1 text-graphite-muted hover:bg-graphite-2 hover:text-graphite-ink shrink-0"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-2.5 rounded-input border border-graphite-2 bg-graphite-2 px-3 py-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-medium text-graphite-ink truncate">
              {adminUser?.displayName || 'COO Administrator'}
            </div>
            <div className="text-[11px] text-graphite-muted truncate">{adminUser?.email}</div>
          </div>
          <span className="shrink-0 rounded-input border border-graphite-glyph-2 px-1.5 py-0.5 text-[10px] font-medium text-graphite-ink">
            Admin
          </span>
        </div>
      </div>

      {/* Compact Single-Screen Vertical Navigation */}
      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto ws-no-scrollbar px-2.5 py-2.5 space-y-3">
        {NAV_GROUPS.map((group, idx) => (
          <div key={idx}>
            {group.title && (
              <div className="px-2.5 mb-1 text-[11px] font-medium text-graphite-muted">
                {group.title}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const badgeCount = item.badgeKey === 'pendingLeaves' ? pendingLeaveCount : 0;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/interns' || item.to === '/dashboard'}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center justify-between rounded-input px-2.5 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                        isActive
                          ? 'bg-accent text-accent-ink'
                          : 'text-graphite-muted hover:bg-graphite-2 hover:text-graphite-ink'
                      }`
                    }
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {badgeCount > 0 && (
                      <span className="ws-mono-num rounded-input bg-graphite-2 border border-graphite-glyph-2 px-1.5 py-0.5 text-xs font-medium text-graphite-ink">
                        {badgeCount}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}

        {/* System Settings & Sign Out */}
        <div className="border-t border-graphite-2 pt-2 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              setHealthResult(null);
              setHealthError('');
              setSettingsOpen(true);
            }}
            className="flex w-full items-center gap-3 rounded-input px-2.5 py-1.5 text-[13px] font-medium text-graphite-muted hover:bg-graphite-2 hover:text-graphite-ink transition-colors duration-150"
          >
            <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>System settings</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              setSignOutConfirmOpen(true);
            }}
            className="flex w-full items-center gap-3 rounded-input px-2.5 py-1.5 text-[13px] font-medium text-graphite-muted hover:bg-graphite-2 hover:text-graphite-ink transition-colors duration-150"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </nav>
    </div>
  );

  const handleToggleSidebar = () => {
    if (isDesktop) {
      setDesktopSidebarOpen((prev) => !prev);
    } else {
      setSidebarOpen((prev) => !prev);
    }
  };

  return (
    <div className="h-screen w-full flex bg-paper overflow-hidden">
      {/* Desktop Sidebar (independent scroll, collapsible via header toggle) */}
      {desktopSidebarOpen && (
        <aside className="hidden lg:block w-64 shrink-0 h-full">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Drawer Overlay (< 768px) */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-[300] flex lg:hidden">
          <div
            className="fixed inset-0 bg-graphite/55"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area (independent vertical scroll) */}
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden bg-paper">
        <header className="shrink-0 z-[200] w-full flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-key-face px-4 py-2">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleToggleSidebar}
              aria-label={
                isDesktop
                  ? desktopSidebarOpen
                    ? 'Collapse side menubar'
                    : 'Expand side menubar'
                  : 'Toggle navigation drawer'
              }
              title={
                isDesktop
                  ? desktopSidebarOpen
                    ? 'Hide side menu'
                    : 'Show side menu'
                  : 'Open navigation menu'
              }
              aria-expanded={isDesktop ? desktopSidebarOpen : sidebarOpen}
              className="ws-key px-2.5 min-h-[36px] shrink-0"
            >
              {isDesktop ? (
                desktopSidebarOpen ? (
                  <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                )
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <BrandWordmark variant="header" />
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <IstLiveClock />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="ws-key px-2.5 shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-accent" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-accent" aria-hidden="true" />
              )}
              <span className="hidden md:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/leaves')}
              className="ws-key shrink-0"
              aria-label={`Pending leaves: ${pendingLeaveCount}`}
            >
              <Bell className="h-4 w-4 text-accent" aria-hidden="true" />
              <span className="hidden sm:inline">Pending leaves</span>
              <span className="ws-mono-num rounded-input bg-accent-wash px-1.5 py-0.5 text-xs font-medium text-accent">
                {pendingLeaveCount}
              </span>
            </button>
          </div>
        </header>

        {/* Real-time New Pending Leave Alert Banner */}
        {liveAlert && (
          <div
            role="status"
            className="shrink-0 mx-4 sm:mx-6 mt-4 ws-surface border-accent px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <div className="text-sm font-medium text-ink">{liveAlert.title}</div>
              <div className="text-xs text-ink-2">{liveAlert.message}</div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setLiveAlert(null);
                  navigate('/leaves');
                }}
                className="ws-key ws-key-primary min-h-[32px] text-xs"
              >
                Review
              </button>
              <button
                type="button"
                onClick={() => setLiveAlert(null)}
                className="ws-key min-h-[32px] text-xs"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 w-full min-w-0 overflow-y-auto bg-paper p-3 sm:p-4">
          <div className="mx-auto w-full max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>

      {/* System Settings & Database Health Check Modal */}
      <Modal
        open={settingsOpen}
        title="Student Welfare Association settings"
        subtitle="Workplace 360 Digital Team Portal v1.0"
        onClose={() => setSettingsOpen(false)}
      >
        <div className="space-y-4 text-sm text-ink-2">
          <div className="ws-well p-4 space-y-2">
            <div>
              <span className="font-medium text-ink">Signed-in admin:</span>{' '}
              {adminUser?.email || 'Not verified'}
            </div>
            <div>
              <span className="font-medium text-ink">Dynamic QR tokens:</span> 32-byte SHA-256 (45s window)
            </div>
            <div>
              <span className="font-medium text-ink">Daily work-type rates:</span> ₹50 / ₹70 / ₹80 / ₹90 / ₹100 / Custom
            </div>
            <div>
              <span className="font-medium text-ink">Leave policy:</span> Unpaid and Emergency only (Sundays and Holidays excluded)
            </div>
            <div>
              <span className="font-medium text-ink">Activity audit trail:</span> Append-only enabled
            </div>
          </div>

          <button
            type="button"
            onClick={handleHealthCheck}
            disabled={healthLoading}
            className="ws-key ws-key-primary"
          >
            <Database className="h-4 w-4" aria-hidden="true" />
            <span>{healthLoading ? 'Testing live connection...' : 'Test DB connection'}</span>
          </button>

          {healthError && (
            <div role="alert" className="rounded-input border border-error p-3 text-xs text-error">
              {healthError}
            </div>
          )}

          {healthResult && (
            <div className="ws-surface p-4 space-y-2 text-xs">
              <div className="font-medium text-ink ws-mono-num">
                Project: {healthResult.projectId} (UID: {healthResult.uid})
              </div>
              {healthResult.collections.map((col) => (
                <div
                  key={col.key}
                  className="flex items-center justify-between py-1.5 border-b border-rule last:border-0"
                >
                  <span className="font-medium text-ink-2">{col.label}</span>
                  {col.ok ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-success ws-mono-num">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Connected ({col.count} docs)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 font-medium text-error">
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      {col.error}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* Sign Out Confirmation Modal */}
      <Modal
        open={signOutConfirmOpen}
        title="Sign out"
        onClose={() => setSignOutConfirmOpen(false)}
        maxWidth="max-w-sm"
      >
        <p className="text-sm text-ink-2">
          Are you sure you want to sign out of the Workplace 360 Admin Portal?
        </p>
        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => setSignOutConfirmOpen(false)}
            className="ws-key"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="ws-key ws-key-danger"
          >
            Sign out
          </button>
        </div>
      </Modal>
    </div>
  );
}
