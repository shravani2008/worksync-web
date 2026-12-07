import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  UserCheck,
  CalendarClock,
  Clock4,
  QrCode,
  LogOut,
  Wallet,
  FileBarChart2,
  ArrowRight,
  IndianRupee,
} from 'lucide-react';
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
  const monthLabel = `${getMonthName(month)} ${year}`;

  return (
    <div className="w-full min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F172A]">Dashboard Overview</h2>
          <p className="text-sm text-[#475569]">
            Real-time Digital Team operations, attendance, approvals, and stipend metrics ({monthLabel})
          </p>
        </div>
      </div>

      {/* Stat Cards matching AdminDashboardFragment */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <button
          type="button"
          onClick={() => navigate('/interns')}
          className="text-left rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs hover:border-[#1E3A8A] transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Total Interns
            </span>
            <span className="rounded-xl bg-[#DBEAFE] p-2 text-[#1E3A8A]">
              <Users className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold text-[#0F172A]">{internStats.total}</div>
          <div className="mt-1 text-xs text-[#475569]">
            {internStats.active} Active • {internStats.completed} Completed
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/attendance/live')}
          className="text-left rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs hover:border-[#0F766E] transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Checked In Today
            </span>
            <span className="rounded-xl bg-[#CCFBF1] p-2 text-[#0F766E]">
              <UserCheck className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold text-[#0F172A]">{checkedInToday}</div>
          <div className="mt-1 text-xs text-[#0F766E] font-medium">Currently in office</div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/leaves')}
          className="text-left rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs hover:border-amber-600 transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Pending Leaves
            </span>
            <span className="rounded-xl bg-[#FEF3C7] p-2 text-[#B45309]">
              <CalendarClock className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold text-[#0F172A]">{pendingLeaves}</div>
          <div className="mt-1 text-xs text-[#B45309] font-medium">Awaiting Admin review</div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/attendance/history')}
          className="text-left rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs hover:border-[#1E3A8A] transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Month Hours
            </span>
            <span className="rounded-xl bg-[#DBEAFE] p-2 text-[#1E3A8A]">
              <Clock4 className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold text-[#0F172A]">{monthlyHours.toFixed(1)}h</div>
          <div className="mt-1 text-xs text-[#475569]">Verified hours this month</div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/payroll')}
          className="text-left rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs hover:border-[#15803D] transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Month Stipend
            </span>
            <span className="rounded-xl bg-[#DCFCE7] p-2 text-[#15803D]">
              <IndianRupee className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold text-[#15803D]">
            ₹ {monthlyPayable.total.toFixed(0)}
          </div>
          <div className="mt-1 text-xs text-[#475569]">
            {monthlyPayable.count} statement(s) generated
          </div>
        </button>
      </div>

      {/* Quick Actions matching AdminDashboardFragment */}
      <div className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xs">
        <h3 className="text-base font-bold text-[#0F172A]">Quick Administrative Actions</h3>
        <p className="text-xs text-[#475569] mt-0.5">
          Launch attendance QR sessions, process monthly stipends, or export reports.
        </p>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => navigate('/qr-kiosk?action=ENTRY')}
            className="flex items-center justify-between rounded-xl bg-[#1E3A8A] px-4 py-4 text-left text-white hover:bg-[#172554] transition shadow-xs"
          >
            <div>
              <div className="flex items-center gap-2 font-semibold text-sm">
                <QrCode className="h-4 w-4" />
                Generate Entry QR
              </div>
              <div className="text-[11px] text-blue-200 mt-1">45s dynamic check-in code</div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/qr-kiosk?action=EXIT')}
            className="flex items-center justify-between rounded-xl bg-[#0F766E] px-4 py-4 text-left text-white hover:opacity-95 transition shadow-xs"
          >
            <div>
              <div className="flex items-center gap-2 font-semibold text-sm">
                <LogOut className="h-4 w-4" />
                Generate Exit QR
              </div>
              <div className="text-[11px] text-teal-100 mt-1">45s dynamic check-out code</div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/payroll')}
            className="flex items-center justify-between rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-4 text-left text-[#0F172A] hover:border-[#1E3A8A] hover:bg-[#DBEAFE]/40 transition"
          >
            <div>
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Wallet className="h-4 w-4 text-[#1E3A8A]" />
                Payroll Control
              </div>
              <div className="text-[11px] text-[#475569] mt-1">Calculate, approve & mark paid</div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#64748B]" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/reports')}
            className="flex items-center justify-between rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-4 text-left text-[#0F172A] hover:border-[#1E3A8A] hover:bg-[#DBEAFE]/40 transition"
          >
            <div>
              <div className="flex items-center gap-2 font-semibold text-sm">
                <FileBarChart2 className="h-4 w-4 text-[#1E3A8A]" />
                Reports & Exports
              </div>
              <div className="text-[11px] text-[#475569] mt-1">Monthly CSV & PDF statements</div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#64748B]" />
          </button>
        </div>
      </div>
    </div>
  );
}
