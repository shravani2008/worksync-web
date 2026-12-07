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
} from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { runDatabaseHealthCheck } from '../services/authService';
import Modal from './Modal';

const NAV_GROUPS = [
  {
    title: null,
    items: [
      { to: '/dashboard', label: 'Dashboard Overview', icon: LayoutDashboard },
      { to: '/qr-kiosk', label: 'QR Attendance Kiosk', icon: QrCode },
      { to: '/attendance/live', label: 'Live Attendance', icon: Clock },
      { to: '/attendance/history', label: 'Attendance History', icon: History },
    ],
  },
  {
    title: 'Digital Team',
    items: [
      { to: '/interns', label: 'Team Intern', icon: Users },
      { to: '/interns/new', label: 'Enroll New Student', icon: UserPlus },
      { to: '/leaves', label: 'Leave Approvals', icon: CalendarCheck, badgeKey: 'pendingLeaves' },
    ],
  },
  {
    title: 'Finance & Operations',
    items: [
      { to: '/payroll', label: 'Payroll Control', icon: Wallet },
      { to: '/holidays', label: 'Holiday Calendar', icon: CalendarDays },
      { to: '/reports', label: 'Reports & Exports', icon: FileBarChart2 },
    ],
  },
  {
    title: 'Governance & System',
    items: [
      { to: '/audit-logs', label: 'Activity History (Audit)', icon: ShieldCheck },
    ],
  },
];

export default function AdminLayout() {
  const { adminUser, signOut } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopSidebarVisible, setDesktopSidebarVisible] = useState(true);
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
              title: `New Leave Request: ${data.internName || 'Student'}`,
              message: data.reason || 'Click Review to inspect pending leave.',
            });
          }
        });
      }
    );
    return () => unsub();
  }, []);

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
    <div className="flex h-full flex-col bg-[#1E3A8A] text-white">
      {/* Admin Drawer Header matching nav_header_admin.xml */}
      <div className="border-b border-blue-800/80 p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/samiti-logo.png"
              alt="Student Welfare Association Logo"
              className="h-12 w-12 rounded-xl bg-white object-contain p-1 shadow-sm"
            />
            <div>
              <div className="text-base font-bold tracking-wide">WORKSYNC</div>
              <div className="text-xs text-blue-200">Student Welfare Association</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="md:hidden rounded-lg p-1 text-blue-200 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-[#172554]/80 p-3 border border-blue-700/50">
          <div className="text-sm font-semibold truncate">{adminUser?.displayName || 'COO Administrator'}</div>
          <div className="text-xs text-blue-200 truncate">{adminUser?.email}</div>
          <span className="mt-2 inline-block rounded bg-white/15 px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase">
            ADMIN
          </span>
        </div>
      </div>

      {/* Scrollable Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group, idx) => (
          <div key={idx}>
            {group.title && (
              <div className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-blue-300">
                {group.title}
              </div>
            )}
            <div className="space-y-1">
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
                      `flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                        isActive
                          ? 'bg-white text-[#1E3A8A] shadow-sm font-semibold'
                          : 'text-blue-100 hover:bg-white/10 hover:text-white'
                      }`
                    }
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {badgeCount > 0 && (
                      <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-slate-900">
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
        <div className="border-t border-blue-800/80 pt-4 space-y-1">
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              setHealthResult(null);
              setHealthError('');
              setSettingsOpen(true);
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-blue-100 hover:bg-white/10 hover:text-white transition"
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>System Settings</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              setSignOutConfirmOpen(true);
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-200 hover:bg-red-500/20 hover:text-white transition"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </nav>
    </div>
  );

  return (
    <div className="h-screen w-full flex overflow-hidden bg-[#F1F5F9]">
      {/* Desktop / Tablet Persistent Side Menubar (visible >= 768px, collapsible via toggle) */}
      {desktopSidebarVisible && (
        <aside className="hidden md:flex md:flex-col w-64 shrink-0 h-full shadow-xl z-20 overflow-hidden border-r border-blue-900/20">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Drawer Overlay (< 768px) */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setSidebarOpen(false)} />
          <div className="relative w-72 max-w-[85vw] h-full z-50">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Panel */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <header className="shrink-0 z-10 w-full flex items-center justify-between gap-4 border-b border-[#CBD5E1] bg-white px-4 sm:px-6 py-3 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            {/* Mobile drawer button */}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden rounded-lg border border-[#CBD5E1] p-2 text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              <Menu className="h-5 w-5" />
            </button>
            {/* Desktop/tablet sidebar collapse toggle */}
            <button
              type="button"
              onClick={() => setDesktopSidebarVisible((v) => !v)}
              aria-label={desktopSidebarVisible ? 'Collapse side menubar' : 'Expand side menubar'}
              title={desktopSidebarVisible ? 'Hide Side Menu' : 'Show Side Menu'}
              className="hidden md:inline-flex rounded-lg border border-[#CBD5E1] p-2 text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              {desktopSidebarVisible ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" />
              )}
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-[#0F172A] truncate">
                WORKSYNC Executive Portal
              </h1>
              <p className="text-xs text-[#475569] truncate">
                Live synced with Firebase worksync-429ab (IST / Asia/Kolkata)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/leaves')}
              className="relative flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#334155] hover:bg-[#E2E8F0] transition"
            >
              <Bell className="h-4 w-4 text-[#1E3A8A]" />
              <span className="hidden sm:inline">Pending Leaves</span>
              <span className="rounded-full bg-[#1E3A8A] px-2 py-0.5 text-[11px] font-bold text-white">
                {pendingLeaveCount}
              </span>
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto overflow-x-hidden">
          {/* Real-time New Pending Leave Alert Banner */}
          {liveAlert && (
            <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-4">
              <div className="flex items-center justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900 shadow-xs">
                <div>
                  <div className="text-sm font-bold">{liveAlert.title}</div>
                  <div className="text-xs">{liveAlert.message}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setLiveAlert(null);
                      navigate('/leaves');
                    }}
                    className="rounded-lg bg-[#1E3A8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#172554]"
                  >
                    Review
                  </button>
                  <button
                    type="button"
                    onClick={() => setLiveAlert(null)}
                    className="rounded-lg px-2 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          )}

          <main className="mx-auto w-full max-w-7xl min-w-0 p-4 sm:p-6">
            <Outlet />
          </main>
        </div>
      </div>

      {/* System Settings & Database Health Check Modal */}
      <Modal
        open={settingsOpen}
        title="Student Welfare Association • Settings"
        subtitle="WorkSync Digital Team Portal v1.0"
        onClose={() => setSettingsOpen(false)}
      >
        <div className="space-y-4 text-sm text-[#334155]">
          <div className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-1.5">
            <div>
              <span className="font-semibold text-[#0F172A]">Signed-in Admin:</span>{' '}
              {adminUser?.email || 'Not verified'}
            </div>
            <div>
              <span className="font-semibold text-[#0F172A]">Dynamic QR Tokens:</span> 32-byte SHA-256 (45s window)
            </div>
            <div>
              <span className="font-semibold text-[#0F172A]">Daily Work-Type Rates:</span> ₹50 / ₹70 / ₹80 / ₹90 / ₹100 / Custom
            </div>
            <div>
              <span className="font-semibold text-[#0F172A]">Leave Policy:</span> Unpaid & Emergency Only (Sundays & Holidays excluded)
            </div>
            <div>
              <span className="font-semibold text-[#0F172A]">Activity Audit Trail:</span> Append-Only Enabled
            </div>
          </div>

          <button
            type="button"
            onClick={handleHealthCheck}
            disabled={healthLoading}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            <Database className="h-4 w-4" />
            {healthLoading ? 'Testing Live Connection...' : 'Test DB Connection'}
          </button>

          {healthError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-[#B91C1C]">
              {healthError}
            </div>
          )}

          {healthResult && (
            <div className="rounded-xl border border-[#CBD5E1] bg-white p-4 space-y-2 text-xs">
              <div className="font-bold text-[#0F172A]">
                Firebase Project: {healthResult.projectId} • UID: {healthResult.uid}
              </div>
              {healthResult.collections.map((col) => (
                <div key={col.key} className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0">
                  <span className="font-medium text-[#334155]">{col.label}</span>
                  {col.ok ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#15803D]">
                      <CheckCircle2 className="h-3.5 w-3.5" /> CONNECTED ({col.count} docs)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#B91C1C]">
                      <AlertCircle className="h-3.5 w-3.5" /> {col.error}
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
        title="Sign Out"
        onClose={() => setSignOutConfirmOpen(false)}
        maxWidth="max-w-sm"
      >
        <p className="text-sm text-[#334155]">
          Are you sure you want to sign out of the WORKSYNC Admin Portal?
        </p>
        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => setSignOutConfirmOpen(false)}
            className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-sm font-semibold text-[#334155] hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="rounded-xl bg-[#B91C1C] px-4 py-2 text-sm font-semibold text-white hover:bg-red-800"
          >
            Sign Out
          </button>
        </div>
      </Modal>
    </div>
  );
}
