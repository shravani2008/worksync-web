import { useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { ChevronLeft, ChevronRight, FileSpreadsheet, FileText } from 'lucide-react';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import {
  exportAttendanceToCsv,
  exportAttendanceToXlsx,
  exportPayrollToCsv,
  exportPayrollToXlsx,
  generateAttendanceReportPdf,
  generatePayrollSummaryReportPdf,
} from '../services/exportService';
import { calculateAverageDailyHours, getDisplayPayrollRate } from '../domain/calculators';
import { formatTime, getCurrentIstYearMonth, getMonthDateRange, getMonthName } from '../utils/dateTimeUtils';

export default function ReportsPage() {
  const [reportType, setReportType] = useState('payroll'); // attendance | payroll
  const [ym, setYm] = useState(getCurrentIstYearMonth());
  const [previewRecords, setPreviewRecords] = useState([]);
  const [loadingCount, setLoadingCount] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadRecords() {
      if (!db) return;
      setLoadingCount(true);
      setError('');
      try {
        if (reportType === 'attendance') {
          const { monthStart, monthEnd } = getMonthDateRange(ym.year, ym.month);
          const snap = await getDocs(
            query(
              collection(db, COLLECTIONS.ATTENDANCE),
              where('date', '>=', monthStart),
              where('date', '<=', monthEnd)
            )
          );
          const list = snap.docs
            .map((d) => ({ ...d.data(), attendanceId: d.id }))
            .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
          if (active) setPreviewRecords(list);
        } else {
          const snap = await getDocs(
            query(
              collection(db, COLLECTIONS.PAYROLL),
              where('year', '==', ym.year),
              where('month', '==', ym.month)
            )
          );
          const list = snap.docs
            .map((d) => ({ ...d.data(), payrollId: d.id }))
            .sort((a, b) => {
              const cmp = (a.internName || '').localeCompare(b.internName || '');
              return cmp !== 0 ? cmp : (a.internId || '').localeCompare(b.internId || '');
            });
          if (active) setPreviewRecords(list);
        }
      } catch (err) {
        if (active) setError(err?.message || 'Error loading report records.');
      } finally {
        if (active) setLoadingCount(false);
      }
    }
    loadRecords();
    return () => {
      active = false;
    };
  }, [reportType, ym.year, ym.month]);

  const shiftMonth = (delta) => {
    let m = ym.month + delta;
    let y = ym.year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setYm({ year: y, month: m });
  };

  const monthName = getMonthName(ym.month);
  const periodUnderscore = `${monthName}_${ym.year}`;
  const periodTitle = `${monthName} ${ym.year}`;

  const handleExport = (mode) => {
    if (previewRecords.length === 0) return;
    setExporting(true);
    try {
      if (reportType === 'attendance') {
        if (mode === 'pdf') generateAttendanceReportPdf(previewRecords, periodTitle);
        else if (mode === 'csv') exportAttendanceToCsv(previewRecords, `Attendance_${periodUnderscore}`);
        else exportAttendanceToXlsx(previewRecords, `Attendance_${periodUnderscore}`, periodTitle);
      } else {
        if (mode === 'pdf') generatePayrollSummaryReportPdf(previewRecords, periodTitle);
        else if (mode === 'csv') exportPayrollToCsv(previewRecords, `Payroll_${periodUnderscore}`);
        else exportPayrollToXlsx(previewRecords, `Payroll_${periodUnderscore}`, periodTitle);
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-[#0F172A]">Reports &amp; Data Export</h2>
        <p className="text-sm text-[#475569]">
          Export attendance sheets and monthly stipend statements (with Total Days Worked &amp; Avg Hours/Day).
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#B91C1C]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Report Type */}
        <div className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-[#0F172A]">1. Select Report Dataset</h3>
          <label className="flex items-start gap-2.5 text-sm text-[#334155] cursor-pointer">
            <input
              type="radio"
              name="reportType"
              checked={reportType === 'attendance'}
              onChange={() => setReportType('attendance')}
              className="mt-1"
            />
            <span>Attendance Logs (Daily punches, shifts, and hours)</span>
          </label>
          <label className="flex items-start gap-2.5 text-sm text-[#334155] cursor-pointer">
            <input
              type="radio"
              name="reportType"
              checked={reportType === 'payroll'}
              onChange={() => setReportType('payroll')}
              className="mt-1"
            />
            <span>Payroll Statements (Gross earnings, adjustments, payable)</span>
          </label>
        </div>

        {/* Period Picker */}
        <div className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs flex flex-col justify-between">
          <h3 className="text-sm font-bold text-[#0F172A]">2. Report Period</h3>
          <div className="flex items-center justify-between my-3">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="rounded-xl border border-[#CBD5E1] p-2 hover:bg-slate-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="text-base font-bold text-[#0F172A]">{periodTitle}</div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="rounded-xl border border-[#CBD5E1] p-2 hover:bg-slate-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="text-xs text-[#475569]">
            {loadingCount
              ? 'Checking available records...'
              : `${previewRecords.length} ${
                  reportType === 'attendance'
                    ? 'attendance punch record(s)'
                    : 'monthly payroll statement(s)'
                } available for export.`}
          </div>
        </div>

        {/* Export Buttons */}
        <div className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs flex flex-col justify-center gap-2.5">
          <button
            type="button"
            disabled={exporting || previewRecords.length === 0}
            onClick={() => handleExport('xlsx')}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#172554] disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" /> Export Spreadsheet (.xlsx)
          </button>
          <button
            type="button"
            disabled={exporting || previewRecords.length === 0}
            onClick={() => handleExport('pdf')}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#DBEAFE] px-4 py-2.5 text-sm font-semibold text-[#1E3A8A] hover:bg-blue-200 disabled:opacity-50"
          >
            <FileText className="h-4 w-4" /> Generate Formal PDF Report
          </button>
          <button
            type="button"
            disabled={exporting || previewRecords.length === 0}
            onClick={() => handleExport('csv')}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#334155] hover:bg-slate-50 disabled:opacity-50"
          >
            Download Raw CSV (.csv)
          </button>
        </div>
      </div>

      {/* Live Preview Table matching exported columns */}
      <div className="rounded-2xl border border-[#CBD5E1] bg-white shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#0F172A]">
            {reportType === 'payroll'
              ? `Monthly Stipend Payroll Statement Preview — ${periodTitle}`
              : `Attendance Report Preview — ${periodTitle}`}
          </h3>
          <span className="text-xs font-semibold text-[#475569]">{previewRecords.length} rows</span>
        </div>

        {previewRecords.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#475569]">
            No records found for {periodTitle}.
          </div>
        ) : reportType === 'payroll' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] font-bold uppercase text-[#475569]">
                <tr>
                  <th className="px-4 py-3">Student (ID)</th>
                  <th className="px-4 py-3">Total Days Worked</th>
                  <th className="px-4 py-3">Total Hours</th>
                  <th className="px-4 py-3">Avg Hrs / Day</th>
                  <th className="px-4 py-3">Eff. Rate</th>
                  <th className="px-4 py-3">Gross</th>
                  <th className="px-4 py-3">Adj</th>
                  <th className="px-4 py-3">Net Payable</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {previewRecords.map((r) => {
                  const avgHrs = calculateAverageDailyHours(r.totalWorkingHours, r.totalAttendanceDays);
                  const effRate = getDisplayPayrollRate(r);
                  return (
                    <tr key={r.payrollId}>
                      <td className="px-4 py-2.5 font-semibold text-[#0F172A]">
                        {r.internName} ({r.internId})
                      </td>
                      <td className="px-4 py-2.5 font-semibold">{r.totalAttendanceDays || 0}</td>
                      <td className="px-4 py-2.5">{Number(r.totalWorkingHours || 0).toFixed(2)}h</td>
                      <td className="px-4 py-2.5 font-semibold text-[#0F766E]">{avgHrs.toFixed(2)}h</td>
                      <td className="px-4 py-2.5">
                        {effRate !== null ? (
                          <div>
                            <span className="font-medium text-[#0F172A]">₹{effRate.toFixed(0)}/hr</span>
                            {r.rateBreakdown && (
                              <div className="text-[11px] text-[#475569]">{r.rateBreakdown}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#64748B]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">₹{Number(r.grossEarnings || 0).toFixed(2)}</td>
                      <td className="px-4 py-2.5">{Number(r.adjustments || 0).toFixed(2)}</td>
                      <td className="px-4 py-2.5 font-bold text-[#1E3A8A]">
                        ₹{Number(r.finalPayableAmount || 0).toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5">{r.payrollStatus}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] font-bold uppercase text-[#475569]">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Date</th>
                  <th className="px-4 py-3 whitespace-nowrap">Student (ID)</th>
                  <th className="px-4 py-3 whitespace-nowrap">Check In</th>
                  <th className="px-4 py-3 whitespace-nowrap">Check Out</th>
                  <th className="px-4 py-3 whitespace-nowrap">Hours</th>
                  <th className="px-4 py-3 whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 whitespace-nowrap">Correction Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {previewRecords.map((r) => (
                  <tr key={r.attendanceId}>
                    <td className="px-4 py-2.5 font-mono whitespace-nowrap">{r.date}</td>
                    <td className="px-4 py-2.5 font-semibold text-[#0F172A] whitespace-nowrap">
                      {r.internName || 'Student'} ({r.internId})
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatTime(r.checkInTime)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatTime(r.checkOutTime)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{(Number(r.totalMinutes || 0) / 60.0).toFixed(2)}h</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{r.status}</td>
                    <td className="px-4 py-2.5">{r.correctionReason || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
