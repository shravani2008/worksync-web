import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { ChevronLeft, ChevronRight, Eye, FileDown, FileSpreadsheet, FileText } from 'lucide-react';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import {
  buildAttendanceReportPdf,
  buildAttendanceSheetData,
  buildPayrollSheetData,
  buildPayrollSummaryReportPdf,
  createPdfBlobUrl,
  exportAttendanceToCsv,
  exportAttendanceToXlsx,
  exportPayrollToCsv,
  exportPayrollToXlsx,
  generateAttendanceReportPdf,
  generatePayrollSummaryReportPdf,
} from '../services/exportService';
import { calculateAverageDailyHours, getDisplayPayrollRate } from '../domain/calculators';
import { formatTime, getCurrentIstYearMonth, getMonthDateRange, getMonthName } from '../utils/dateTimeUtils';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

export default function ReportsPage() {
  const [reportType, setReportType] = useState('payroll');
  const [ym, setYm] = useState(getCurrentIstYearMonth());
  const [previewRecords, setPreviewRecords] = useState([]);
  const [loadingCount, setLoadingCount] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [pdfPreview, setPdfPreview] = useState(null);
  const [sheetPreview, setSheetPreview] = useState(null);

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

  const deptHoursChart = useMemo(() => {
    if (reportType !== 'payroll') return [];
    const map = new Map();
    for (const r of previewRecords) {
      const dept = r.departmentName || 'Digital Team';
      map.set(dept, (map.get(dept) || 0) + Number(r.totalWorkingHours || 0));
    }
    const entries = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
    const maxHours = Math.max(1, ...entries.map(([, h]) => h));
    return entries.map(([dept, hrs]) => ({
      dept,
      hrs,
      pct: hrs > 0 ? Math.round((hrs / maxHours) * 100) : 0,
    }));
  }, [reportType, previewRecords]);

  const handlePreviewPdf = () => {
    if (previewRecords.length === 0) return;
    const built =
      reportType === 'attendance'
        ? buildAttendanceReportPdf(previewRecords, periodTitle)
        : buildPayrollSummaryReportPdf(previewRecords, periodTitle);
    const blobUrl = createPdfBlobUrl(built.doc);
    setPdfPreview((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return { doc: built.doc, fileName: built.fileName, blobUrl };
    });
  };

  const closePdfPreview = () => {
    setPdfPreview((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });
  };

  const handlePreviewSheet = () => {
    if (previewRecords.length === 0) return;
    const sheetData =
      reportType === 'attendance'
        ? buildAttendanceSheetData(previewRecords, periodTitle)
        : buildPayrollSheetData(previewRecords, periodTitle);
    setSheetPreview(sheetData);
  };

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
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-ink">Reports and data export</h1>
        <p className="text-sm text-muted mt-1">
          Export attendance sheets and monthly stipend statements (with Total Days Worked and Avg Hours/Day).
        </p>
      </div>

      {error && (
        <div role="alert" className="ws-surface border-error px-4 py-3 text-sm text-error">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Dataset Picker */}
        <section className="ws-surface p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold text-ink">1. Select report dataset</h2>
          <label className="flex items-start gap-2.5 text-sm text-ink-2 cursor-pointer">
            <input
              type="radio"
              name="reportType"
              checked={reportType === 'attendance'}
              onChange={() => setReportType('attendance')}
              className="mt-1"
            />
            <span>Attendance logs (daily punches, shifts, and hours)</span>
          </label>
          <label className="flex items-start gap-2.5 text-sm text-ink-2 cursor-pointer">
            <input
              type="radio"
              name="reportType"
              checked={reportType === 'payroll'}
              onChange={() => setReportType('payroll')}
              className="mt-1"
            />
            <span>Payroll statements (gross earnings, adjustments, payable)</span>
          </label>
        </section>

        {/* Period Picker */}
        <section className="ws-surface p-5 flex flex-col justify-between">
          <h2 className="font-display text-sm font-semibold text-ink">2. Report period</h2>
          <div className="flex items-center justify-between my-3">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="ws-key px-2.5"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="font-display text-base font-semibold text-ink">{periodTitle}</div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="ws-key px-2.5"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="text-xs text-muted">
            {loadingCount
              ? 'Checking available records...'
              : `${previewRecords.length} ${
                  reportType === 'attendance'
                    ? 'attendance punch record(s)'
                    : 'monthly payroll statement(s)'
                } available for export.`}
          </div>
        </section>

        {/* Export & View Actions */}
        <section className="ws-surface p-5 flex flex-col justify-center gap-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={exporting || previewRecords.length === 0}
              onClick={handlePreviewSheet}
              className="ws-key w-full whitespace-nowrap text-xs"
            >
              <Eye className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>View sheet</span>
            </button>
            <button
              type="button"
              disabled={exporting || previewRecords.length === 0}
              onClick={handlePreviewPdf}
              className="ws-key w-full whitespace-nowrap text-xs"
            >
              <Eye className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>View PDF</span>
            </button>
          </div>
          <button
            type="button"
            disabled={exporting || previewRecords.length === 0}
            onClick={() => handleExport('xlsx')}
            className="ws-key ws-key-primary w-full whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            <span>Export spreadsheet (.xlsx)</span>
          </button>
          <button
            type="button"
            disabled={exporting || previewRecords.length === 0}
            onClick={() => handleExport('pdf')}
            className="ws-key w-full whitespace-nowrap"
          >
            <FileText className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>Download formal PDF</span>
          </button>
          <button
            type="button"
            disabled={exporting || previewRecords.length === 0}
            onClick={() => handleExport('csv')}
            className="ws-key w-full text-xs"
          >
            Download raw CSV (.csv)
          </button>
        </section>
      </div>

      {/* Cobalt Department Hours Distribution Bar Chart */}
      {reportType === 'payroll' && deptHoursChart.some((item) => item.hrs > 0) && (
        <section className="ws-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-ink">
              Verified hours by department ({periodTitle})
            </h2>
            <span className="text-xs text-muted">Proportional scale</span>
          </div>
          <div className="space-y-2.5">
            {deptHoursChart.map((item) => (
              <div key={item.dept} className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2 text-xs">
                <div className="sm:col-span-4 text-ink-2 truncate">{item.dept}</div>
                <div className="sm:col-span-7 h-2.5 rounded-pill bg-paper-2 overflow-hidden">
                  <div
                    className="h-full bg-accent rounded-pill"
                    style={{ width: `${Math.max(item.hrs > 0 ? 4 : 0, item.pct)}%` }}
                  />
                </div>
                <div className="sm:col-span-1 text-right ws-mono-num font-medium text-ink">
                  {item.hrs.toFixed(1)}h
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Live Preview Table */}
      <section className="ws-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-rule bg-paper-2 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-ink">
            {reportType === 'payroll'
              ? `Monthly stipend payroll statement preview (${periodTitle})`
              : `Attendance report preview (${periodTitle})`}
          </h2>
          <span className="ws-mono-num text-xs font-medium text-muted">
            {previewRecords.length} rows
          </span>
        </div>

        {previewRecords.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted">
            No records found for {periodTitle}.
          </div>
        ) : reportType === 'payroll' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs ws-table">
              <thead>
                <tr>
                  <th className="px-4 py-3">Student (ID)</th>
                  <th className="px-4 py-3">Total days worked</th>
                  <th className="px-4 py-3">Total hours</th>
                  <th className="px-4 py-3">Avg hrs / day</th>
                  <th className="px-4 py-3">Eff. rate</th>
                  <th className="px-4 py-3">Gross</th>
                  <th className="px-4 py-3">Adj</th>
                  <th className="px-4 py-3">Net payable</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {previewRecords.map((r) => {
                  const avgHrs = calculateAverageDailyHours(r.totalWorkingHours, r.totalAttendanceDays);
                  const effRate = getDisplayPayrollRate(r);
                  return (
                    <tr key={r.payrollId} className="hover:bg-paper-2">
                      <td className="px-4 py-2.5 font-medium text-ink">
                        {r.internName} ({r.internId})
                      </td>
                      <td className="px-4 py-2.5 ws-mono-num font-medium text-ink">
                        {r.totalAttendanceDays || 0}
                      </td>
                      <td className="px-4 py-2.5 ws-mono-num text-ink">
                        {Number(r.totalWorkingHours || 0).toFixed(2)}h
                      </td>
                      <td className="px-4 py-2.5 ws-mono-num font-medium text-accent">
                        {avgHrs.toFixed(2)}h
                      </td>
                      <td className="px-4 py-2.5">
                        {effRate !== null ? (
                          <div>
                            <span className="ws-mono-num font-medium text-ink">₹{effRate.toFixed(0)}/hr</span>
                            {r.rateBreakdown && (
                              <div className="text-xs text-muted">{r.rateBreakdown}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted">N/A</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 ws-mono-num text-ink-2">
                        ₹{Number(r.grossEarnings || 0).toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 ws-mono-num text-ink-2">
                        ₹{Number(r.adjustments || 0).toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 ws-mono-num font-medium text-accent">
                        ₹{Number(r.finalPayableAmount || 0).toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={r.payrollStatus} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs ws-table">
              <thead>
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Student (ID)</th>
                  <th className="px-4 py-3">Check-in</th>
                  <th className="px-4 py-3">Check-out</th>
                  <th className="px-4 py-3">Hours</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Correction reason</th>
                </tr>
              </thead>
              <tbody>
                {previewRecords.map((r) => (
                  <tr key={r.attendanceId} className="hover:bg-paper-2">
                    <td className="px-4 py-2.5 ws-mono-num whitespace-nowrap text-ink-2">{r.date}</td>
                    <td className="px-4 py-2.5 font-medium text-ink whitespace-nowrap">
                      {r.internName || 'Student'} ({r.internId})
                    </td>
                    <td className="px-4 py-2.5 ws-mono-num whitespace-nowrap text-ink-2">
                      {formatTime(r.checkInTime)}
                    </td>
                    <td className="px-4 py-2.5 ws-mono-num whitespace-nowrap text-ink-2">
                      {formatTime(r.checkOutTime)}
                    </td>
                    <td className="px-4 py-2.5 ws-mono-num whitespace-nowrap text-ink">
                      {(Number(r.totalMinutes || 0) / 60.0).toFixed(2)}h
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-2.5 text-ink-2">{r.correctionReason || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* View PDF Preview Modal */}
      <Modal
        open={Boolean(pdfPreview)}
        title={reportType === 'payroll' ? `Payroll PDF Preview (${periodTitle})` : `Attendance PDF Preview (${periodTitle})`}
        subtitle={pdfPreview?.fileName}
        onClose={closePdfPreview}
        maxWidth="max-w-5xl"
      >
        {pdfPreview && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted ws-mono-num">{previewRecords.length} records</span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={closePdfPreview} className="ws-key text-xs">
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => pdfPreview.doc.save(pdfPreview.fileName)}
                  className="ws-key ws-key-primary text-xs"
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download PDF</span>
                </button>
              </div>
            </div>
            <iframe
              src={pdfPreview.blobUrl}
              title="Report PDF preview"
              className="w-full h-[65vh] rounded-card border border-rule bg-paper-2"
            />
          </div>
        )}
      </Modal>

      {/* View Spreadsheet Sheet Preview Modal */}
      <Modal
        open={Boolean(sheetPreview)}
        title={sheetPreview?.title || 'Spreadsheet preview'}
        subtitle={`${sheetPreview?.rows?.length || 0} rows`}
        onClose={() => setSheetPreview(null)}
        maxWidth="max-w-5xl"
      >
        {sheetPreview && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="ws-key text-xs"
              >
                <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download .csv</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('xlsx')}
                className="ws-key ws-key-primary text-xs"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download .xlsx</span>
              </button>
            </div>
            <div className="overflow-auto max-h-[62vh] rounded-card border border-rule">
              <table className="w-full text-left text-xs ws-table">
                <thead>
                  <tr className="bg-paper-2">
                    {sheetPreview.headers.map((h) => (
                      <th key={h} className="px-3 py-2.5 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sheetPreview.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-paper-2">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-2 whitespace-nowrap text-ink-2">
                          {String(cell ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {sheetPreview.totalsRow && (
                    <tr className="bg-accent-wash font-semibold text-ink">
                      {sheetPreview.totalsRow.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-2.5 whitespace-nowrap ws-mono-num">
                          {String(cell ?? '')}
                        </td>
                      ))}
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
