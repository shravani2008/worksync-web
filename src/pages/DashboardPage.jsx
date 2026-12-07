import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QrCode, LogOut, Wallet, FileBarChart2, ArrowRight } from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { getCurrentIstYearMonth, getMonthDateRange, getMonthName, getTodayDateString } from '../utils/dateTimeUtils';

export default function DashboardPage() {
  const navigate = useNavigate();
  const [internStats, setInternStats] = useState({ total: 0, active: 0, completed: 0 });
  const [checkedInToday, setCheckedInToday] = useState(0);
  const [pendingLeaves, setPendingLeaves] = useState(0);
  const [monthlyHours, setMonthlyHours] = useState(0);
  const [monthlyPayable, setMonthlyPayable] = useState({ count: 0, total: 0 });

  useEffect(() => {
    if (!db) return;
    const today = getTodayDateString();
    const { year, month } = getCurrentIstYearMonth();
    const { monthStart, monthEnd } = getMonthDateRange(year, month);

    const unsubInterns = onSnapshot(collection(db, COLLECTIONS.INTERNS), (snap) => {
      let active = 0;
      let completed = 0;
      snap.docs.forEach((d) => {
        const s = String(d.data().status || 'ACTIVE').toUpperCase();
        if (s === 'ACTIVE') active++;
        else if (s === 'COMPLETED') completed++;
      });
      setInternStats({ total: snap.size, active, completed });
    });

    const unsubToday = onSnapshot(
      query(collection(db, COLLECTIONS.ATTENDANCE), where('date', '==', today)),
      (snap) => {
        const count = snap.docs.filter(
          (d) => String(d.data().status || '').toUpperCase() === 'CHECKED_IN'
        ).length;
        setCheckedInToday(count);
      }
    );

    const unsubLeaves = onSnapshot(
      query(collection(db, COLLECTIONS.LEAVE_REQUESTS), where('status', '==', 'PENDING')),
      (snap) => setPendingLeaves(snap.size)
    );

    const unsubHours = onSnapshot(
      query(
        collection(db, COLLECTIONS.ATTENDANCE),
        where('date', '>=', monthStart),
        where('date', '<=', monthEnd)
      ),
      (snap) => {
        const mins = snap.docs.reduce((sum, d) => sum + Number(d.data().totalMinutes || 0), 0);
        setMonthlyHours(mins / 60.0);
      }
    );

    const unsubPayroll = onSnapshot(
      query(
        collection(db, COLLECTIONS.PAYROLL),
        where('year', '==', year),
        where('month', '==', month)
      ),
      (snap) => {
        const total = snap.docs.reduce(
          (sum, d) => sum + Number(d.data().finalPayableAmount || 0),
          0
        );
        setMonthlyPayable({ count: snap.size, total });
      }
    );

    return () => {
      unsubInterns();
      unsubToday();
      unsubLeaves();
      unsubHours();
      unsubPayroll();
    };
  }, []);

  const { year, month } = getCurrentIstYearMonth();
  const monthLabel = `${getMonthName(month).charAt(0)}${getMonthName(month).slice(1).toLowerCase()} ${year}`;

  return (
    <div className="w-full min-w-0 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">Dashboard overview</h1>
          <p className="text-sm text-muted mt-1">
            Real-time Digital Team operations, attendance, approvals, and stipend metrics ({monthLabel}).
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/qr-kiosk?action=ENTRY')}
          className="ws-key ws-key-primary"
        >
          <QrCode className="h-4 w-4" aria-hidden="true" />
          <span>Open QR kiosk</span>
        </button>
      </div>

      {/* Cobalt Surface Ladder: Stat Strip separated by vertical hairlines */}
      <section aria-label="Operational metrics" className="ws-surface">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-rule">
          <div className="p-5 flex flex-col justify-between gap-2">
            <div>
              <div className="text-xs text-muted">Total interns</div>
              <div className="mt-2 font-display text-3xl font-semibold ws-mono-num text-ink">
                {internStats.total}
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/interns')}
              className="self-start text-xs font-medium text-accent hover:underline whitespace-nowrap"
            >
              {internStats.active} active, {internStats.completed} completed
            </button>
          </div>

          <div className="p-5 flex flex-col justify-between gap-2">
            <div>
              <div className="text-xs text-muted">Checked in today</div>
              <div className="mt-2 font-display text-3xl font-semibold ws-mono-num text-accent">
                {checkedInToday}
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/attendance/live')}
              className="self-start text-xs font-medium text-ink-2 hover:text-accent hover:underline whitespace-nowrap"
            >
              Live attendance
            </button>
          </div>

          <div className="p-5 flex flex-col justify-between gap-2">
            <div>
              <div className="text-xs text-muted">Pending leaves</div>
              <div className="mt-2 font-display text-3xl font-semibold ws-mono-num text-ink">
                {pendingLeaves}
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/leaves')}
              className="self-start text-xs font-medium text-accent hover:underline whitespace-nowrap"
            >
              Review queue
            </button>
          </div>

          <div className="p-5 flex flex-col justify-between gap-2">
            <div>
              <div className="text-xs text-muted">Month hours</div>
              <div className="mt-2 font-display text-3xl font-semibold ws-mono-num text-ink">
                {monthlyHours.toFixed(1)}h
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/attendance/history')}
              className="self-start text-xs font-medium text-ink-2 hover:text-accent hover:underline whitespace-nowrap"
            >
              Attendance log
            </button>
          </div>

          <div className="p-5 flex flex-col justify-between gap-2">
            <div>
              <div className="text-xs text-muted">Month stipend</div>
              <div className="mt-2 font-display text-3xl font-semibold ws-mono-num text-success">
                ₹{monthlyPayable.total.toFixed(0)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/payroll')}
              className="self-start text-xs font-medium text-accent hover:underline whitespace-nowrap"
            >
              {monthlyPayable.count} statements
            </button>
          </div>
        </div>
      </section>

      {/* Quick Administrative Actions */}
      <section className="ws-surface p-5 space-y-4">
        <div className="border-b border-rule pb-3">
          <h2 className="font-display text-base font-semibold text-ink">Quick administrative actions</h2>
          <p className="text-xs text-muted mt-0.5">
            Launch attendance QR sessions, process monthly stipends, or export reports.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => navigate('/qr-kiosk?action=ENTRY')}
            className="ws-key ws-key-primary min-h-[56px] justify-between px-4 text-left"
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Generate entry QR</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/qr-kiosk?action=EXIT')}
            className="ws-key min-h-[56px] justify-between px-4 text-left"
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <LogOut className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
              <span>Generate exit QR</span>
            </span>
            <ArrowRight className="h-4 w-4 text-muted shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/payroll')}
            className="ws-key min-h-[56px] justify-between px-4 text-left"
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <Wallet className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
              <span>Payroll control</span>
            </span>
            <ArrowRight className="h-4 w-4 text-muted shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/reports')}
            className="ws-key min-h-[56px] justify-between px-4 text-left"
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <FileBarChart2 className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
              <span>Reports and exports</span>
            </span>
            <ArrowRight className="h-4 w-4 text-muted shrink-0" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
}
