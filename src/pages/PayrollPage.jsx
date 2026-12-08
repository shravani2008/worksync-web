import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calculator,
  Check,
  DollarSign,
  SlidersHorizontal,
  FileDown,
  Eye,
  AlertTriangle,
  Search,
  RotateCcw,
  X,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  applyPayrollAdjustment,
  approvePayrollSlip,
  generateMonthlyPayrollBatch,
  recordPayrollPayment,
  subscribeToMonthlyPayroll,
} from '../services/payrollService';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import {
  buildIndividualPayslipPdf,
  createPdfBlobUrl,
  generateIndividualPayslipPdf,
} from '../services/exportService';
import { calculateAverageDailyHours, isPayrollFinalized } from '../domain/calculators';
import {
  formatDate,
  formatDateString,
  getCurrentIstYearMonth,
  getMonthDateRange,
  getMonthName,
} from '../utils/dateTimeUtils';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => i + 1);

export default function PayrollPage() {
  const { adminUser } = useAuth();
  const initialYm = getCurrentIstYearMonth();
  const [ym, setYm] = useState(initialYm);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Preview 01 search & date filters (client-side over loaded monthly slips)
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Modals
  const [approveTarget, setApproveTarget] = useState(null);
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [payTarget, setPayTarget] = useState(null);
  const [payRef, setPayRef] = useState('');
  const [modalError, setModalError] = useState('');
  const [slipPreview, setSlipPreview] = useState(null);

  const yearOptions = useMemo(() => {
    const base = initialYm.year;
    return [base - 1, base, base + 1];
  }, [initialYm.year]);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeToMonthlyPayroll(
      ym.year,
      ym.month,
      (list) => {
        setRecords(list);
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [ym.year, ym.month]);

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

  const dateRangeInvalid = Boolean(fromDate && toDate && fromDate > toDate);

  const filteredRecords = useMemo(() => {
    if (dateRangeInvalid) return [];
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (fromDate || toDate) {
        const refDate = formatDateString(r.paymentDate || r.generatedAt || r.updatedAt);
        if (refDate === 'N/A') return false;
        if (fromDate && refDate < fromDate) return false;
        if (toDate && refDate > toDate) return false;
      }
      if (!q) return true;
      return [r.internName, r.internId, r.departmentName, r.payrollId, r.payrollStatus, r.paymentReference]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q));
    });
  }, [records, search, fromDate, toDate, dateRangeInvalid]);

  const handleResetFilters = () => {
    setSearch('');
    setFromDate('');
    setToDate('');
    setYm(initialYm);
  };

  const handleGenerateBatch = async () => {
    setGenerating(true);
    setError('');
    setToast('');
    try {
      const count = await generateMonthlyPayrollBatch(ym.year, ym.month, adminUser?.uid || 'ADMIN');
      setToast(
        count > 0
          ? `Calculated monthly stipend for ${count} student(s).`
          : 'All active slips are already Approved/Paid, or no active students found.'
      );
    } catch (err) {
      setError(err?.message || 'Calculation error.');
    } finally {
      setGenerating(false);
    }
  };

  const handleConfirmApprove = async () => {
    if (!approveTarget) return;
    setBusy(true);
    setModalError('');
    try {
      await approvePayrollSlip(approveTarget.payrollId, adminUser?.uid || 'ADMIN');
      setApproveTarget(null);
      setToast('Payroll statement approved successfully.');
    } catch (err) {
      setModalError(err?.message || 'Failed to approve payroll.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmAdjust = async (e) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setBusy(true);
    setModalError('');
    try {
      await applyPayrollAdjustment(
        adjustTarget.payrollId,
        adjAmount,
        adjReason,
        adminUser?.uid || 'ADMIN'
      );
      setAdjustTarget(null);
      setToast('Stipend adjustment applied successfully.');
    } catch (err) {
      setModalError(err?.message || 'Failed to apply adjustment.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPayment = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    setBusy(true);
    setModalError('');
    try {
      await recordPayrollPayment(payTarget.payrollId, payRef, adminUser?.uid || 'ADMIN');
      setPayTarget(null);
      setToast('Payment disbursement recorded successfully.');
    } catch (err) {
      setModalError(err?.message || 'Failed to record payment.');
    } finally {
      setBusy(false);
    }
  };

  const totalPayable = filteredRecords.reduce((sum, r) => sum + Number(r.finalPayableAmount || 0), 0);
  const totalHours = filteredRecords.reduce((sum, r) => sum + Number(r.totalWorkingHours || 0), 0);

  const fetchMonthAttendanceForSlip = async (r) => {
    try {
      const { monthStart, monthEnd } = getMonthDateRange(r.year || ym.year, r.month || ym.month);
      if (db && r.internId) {
        const snap = await getDocs(
          query(collection(db, COLLECTIONS.ATTENDANCE), where('internId', '==', r.internId))
        );
        return snap.docs
          .map((d) => ({ ...d.data(), attendanceId: d.id }))
          .filter((a) => a.date && a.date >= monthStart && a.date <= monthEnd);
      }
    } catch {
      // Fallback to empty day array if attendance fetch fails
    }
    return [];
  };

  const handleViewSlip = async (r) => {
    const monthAtt = await fetchMonthAttendanceForSlip(r);
    const { doc, fileName, dailyRows } = buildIndividualPayslipPdf(r, monthAtt);
    const blobUrl = createPdfBlobUrl(doc);
    setSlipPreview((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return { record: r, doc, fileName, blobUrl, dailyRows };
    });
  };

  const closeSlipPreview = () => {
    setSlipPreview((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });
  };

  const handleDownloadSlip = async (r) => {
    const monthAtt = await fetchMonthAttendanceForSlip(r);
    generateIndividualPayslipPdf(r, monthAtt);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">Payroll control</h1>
          <p className="text-sm text-muted mt-1">
            Payable equals the sum of daily hours by daily work-type rate plus authorized adjustments (₹0 on leave days).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleResetFilters} className="ws-key">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset filters</span>
          </button>
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateBatch}
            className="ws-key ws-key-primary"
          >
            <Calculator className="h-4 w-4" aria-hidden="true" />
            <span>{generating ? 'Calculating...' : 'Calculate monthly stipends'}</span>
          </button>
        </div>
      </div>

      {/* Integrated Search + Monthly Selector + From/To Date Range */}
      <section aria-label="Payroll filters" className="ws-surface p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label htmlFor="pay-search" className="block text-xs font-medium text-ink-2 mb-1">
              Search student or slip ID
            </label>
            <div className="relative">
              <Search
                className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="pay-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, DTE ID, department, UTR..."
                className="ws-input pl-9 pr-8"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-input p-1 text-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-4 flex items-end gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous billing month"
              className="ws-key px-2.5 min-h-[38px]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="flex-1">
              <label htmlFor="pay-month" className="block text-xs font-medium text-ink-2 mb-1">
                Month
              </label>
              <select
                id="pay-month"
                value={ym.month}
                onChange={(e) => setYm((prev) => ({ ...prev, month: Number(e.target.value) }))}
                className="ws-input"
              >
                {MONTH_OPTIONS.map((m) => {
                  const name = getMonthName(m);
                  return (
                    <option key={m} value={m}>
                      {name.charAt(0) + name.slice(1).toLowerCase()}
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="w-24">
              <label htmlFor="pay-year" className="block text-xs font-medium text-ink-2 mb-1">
                Year
              </label>
              <select
                id="pay-year"
                value={ym.year}
                onChange={(e) => setYm((prev) => ({ ...prev, year: Number(e.target.value) }))}
                className="ws-input"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next billing month"
              className="ws-key px-2.5 min-h-[38px]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="pay-from" className="block text-xs font-medium text-ink-2 mb-1">
              From (slip date)
            </label>
            <input
              id="pay-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="ws-input"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="pay-to" className="block text-xs font-medium text-ink-2 mb-1">
              To (slip date)
            </label>
            <input
              id="pay-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="ws-input"
            />
          </div>
        </div>

        {dateRangeInvalid && (
          <div role="alert" className="flex items-center gap-2 text-xs text-error pt-1">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>The From date cannot be later than the To date.</span>
          </div>
        )}
      </section>

      {/* Summary Strip */}
      <section className="ws-surface grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-rule">
        <div className="p-4">
          <div className="text-xs text-muted">Matching statements</div>
          <div className="mt-1 font-display text-2xl font-semibold ws-mono-num text-ink">
            {filteredRecords.length}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-muted">Verified hours</div>
          <div className="mt-1 font-display text-2xl font-semibold ws-mono-num text-ink">
            {totalHours.toFixed(1)}h
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-muted">Total team stipend payable</div>
          <div className="mt-1 font-display text-2xl font-semibold ws-mono-num text-success">
            ₹{totalPayable.toFixed(2)}
          </div>
        </div>
      </section>

      {toast && (
        <div role="status" className="ws-surface border-success px-4 py-3 text-sm text-success">
          {toast}
        </div>
      )}
      {error && (
        <div role="alert" className="ws-surface border-error px-4 py-3 text-sm text-error">
          {error}
        </div>
      )}

      {/* Payroll Table */}
      <div className="ws-surface overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-muted">Loading payroll statements…</div>
        ) : records.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted">
            No payroll records generated for {getMonthName(ym.month)} {ym.year}. Click{' '}
            <strong>Calculate monthly stipends</strong> above.
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="font-display text-base font-medium text-ink">
              No payroll statements match your filters
            </div>
            <button type="button" onClick={handleResetFilters} className="ws-key mt-2">
              Reset filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm ws-table">
              <thead>
                <tr className="bg-paper-2">
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Days</th>
                  <th className="px-4 py-3">Hours / Avg</th>
                  <th className="px-4 py-3">Gross</th>
                  <th className="px-4 py-3">Adjustments</th>
                  <th className="px-4 py-3">Net payable</th>
                  <th className="px-4 py-3">Status and payment</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((r) => {
                  const finalized = isPayrollFinalized(r.payrollStatus);
                  const anomalyBlocked = Boolean(r.hasRateAnomalies || r.payrollStatus === 'PENDING_ADMIN_REVIEW');
                  const avgHrs = calculateAverageDailyHours(r.totalWorkingHours, r.totalAttendanceDays);
                  return (
                    <tr key={r.payrollId} className="hover:bg-paper-2">
                      <td className="px-4 py-3">
                        <div className="font-medium text-ink">{r.internName || 'Student'}</div>
                        <div className="text-xs ws-mono-num text-muted">
                          {r.internId} ({r.departmentName})
                        </div>
                      </td>
                      <td className="px-4 py-3 ws-mono-num text-xs font-medium text-ink">
                        {r.totalAttendanceDays || 0}d
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-2">
                        <div className="ws-mono-num font-medium text-ink">
                          {Number(r.totalWorkingHours || 0).toFixed(2)}h
                        </div>
                        <div className="ws-mono-num text-muted">
                          Avg {avgHrs.toFixed(2)}h/d
                        </div>
                        {r.rateBreakdown && (
                          <div className="text-xs text-accent mt-0.5 max-w-[240px]">
                            {r.rateBreakdown}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 ws-mono-num text-xs font-medium text-ink-2">
                        ₹{Number(r.grossEarnings || 0).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {r.adjustments ? (
                          <div>
                            <span
                              className={`ws-mono-num font-medium ${
                                r.adjustments > 0 ? 'text-success' : 'text-error'
                              }`}
                            >
                              {r.adjustments > 0 ? '+' : ''}₹{Number(r.adjustments).toFixed(2)}
                            </span>
                            {r.adjustmentReason && (
                              <div className="text-xs text-muted max-w-[160px] truncate" title={r.adjustmentReason}>
                                {r.adjustmentReason}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="ws-mono-num text-muted">₹0.00</span>
                        )}
                      </td>
                      <td className="px-4 py-3 ws-mono-num font-medium text-accent">
                        ₹{Number(r.finalPayableAmount || 0).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 space-y-1">
                        <StatusBadge status={r.payrollStatus} />
                        {anomalyBlocked && (
                          <div className="flex items-center gap-1 text-xs font-medium text-error">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{Math.max(1, r.rateAnomalyCount || 0)} rate anomaly</span>
                          </div>
                        )}
                        {r.paymentReference && (
                          <div className="text-xs text-success ws-mono-num">
                            Ref: {r.paymentReference} {r.paymentDate ? `(${formatDate(r.paymentDate)})` : ''}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        {!finalized && !anomalyBlocked && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setModalError('');
                                setApproveTarget(r);
                              }}
                              className="ws-key min-h-[30px] px-2.5 text-xs"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setModalError('');
                                setAdjAmount('');
                                setAdjReason('');
                                setAdjustTarget(r);
                              }}
                              className="ws-key min-h-[30px] px-2.5 text-xs"
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Adjust</span>
                            </button>
                          </>
                        )}
                        {r.payrollStatus === 'APPROVED' && (
                          <button
                            type="button"
                            onClick={() => {
                              setModalError('');
                              setPayRef('');
                              setPayTarget(r);
                            }}
                            className="ws-key ws-key-primary min-h-[30px] px-2.5 text-xs"
                          >
                            <DollarSign className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Mark paid</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleViewSlip(r)}
                          className="ws-key ws-key-primary min-h-[30px] px-2.5 text-xs"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>View slip</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadSlip(r)}
                          className="ws-key min-h-[30px] px-2.5 text-xs"
                        >
                          <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>PDF</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Approve Modal */}
      <Modal open={Boolean(approveTarget)} title="Approve payroll statement" onClose={() => setApproveTarget(null)} maxWidth="max-w-md">
        {approveTarget && (
          <div className="space-y-4">
            <p className="text-sm text-ink-2">
              Approve statement for <strong>{approveTarget.internName} ({approveTarget.internId})</strong> with net payable{' '}
              <strong className="ws-mono-num">₹{Number(approveTarget.finalPayableAmount || 0).toFixed(2)}</strong>?
            </p>
            {modalError && <div role="alert" className="rounded-input border border-error p-3 text-xs text-error">{modalError}</div>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setApproveTarget(null)} className="ws-key">Cancel</button>
              <button type="button" disabled={busy} onClick={handleConfirmApprove} className="ws-key ws-key-primary">
                {busy ? 'Approving...' : 'Approve'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Adjust Modal */}
      <Modal open={Boolean(adjustTarget)} title="Apply stipend bonus or deduction" onClose={() => setAdjustTarget(null)} maxWidth="max-w-md">
        {adjustTarget && (
          <form onSubmit={handleConfirmAdjust} className="space-y-4">
            <p className="text-xs text-ink-2">
              Add positive bonus (e.g. 500) or negative deduction (e.g. -200) for <strong>{adjustTarget.internName}</strong>.
            </p>
            {modalError && <div role="alert" className="rounded-input border border-error p-3 text-xs text-error">{modalError}</div>}
            <div>
              <label htmlFor="adj-amt" className="block text-xs font-medium text-ink-2 mb-1">Adjustment amount (₹)</label>
              <input
                id="adj-amt"
                type="number"
                step="0.5"
                required
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
                placeholder="+500 or -200"
                className="ws-input"
              />
            </div>
            <div>
              <label htmlFor="adj-reason" className="block text-xs font-medium text-ink-2 mb-1">Reason for adjustment</label>
              <input
                id="adj-reason"
                type="text"
                required
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="Mandatory explanation..."
                className="ws-input"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdjustTarget(null)} className="ws-key">Cancel</button>
              <button type="submit" disabled={busy} className="ws-key ws-key-primary">
                {busy ? 'Applying...' : 'Apply'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Record Payment Modal */}
      <Modal open={Boolean(payTarget)} title="Record payment disbursement" onClose={() => setPayTarget(null)} maxWidth="max-w-md">
        {payTarget && (
          <form onSubmit={handleConfirmPayment} className="space-y-4">
            <p className="text-sm text-ink-2">
              Mark <strong className="ws-mono-num">₹{Number(payTarget.finalPayableAmount || 0).toFixed(2)}</strong> as PAID to{' '}
              <strong>{payTarget.internName}</strong>?
            </p>
            {modalError && <div role="alert" className="rounded-input border border-error p-3 text-xs text-error">{modalError}</div>}
            <div>
              <label htmlFor="pay-ref" className="block text-xs font-medium text-ink-2 mb-1">
                Bank UTR / Transaction / Cheque reference
              </label>
              <input
                id="pay-ref"
                type="text"
                required
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="e.g. UTR9381283849"
                className="ws-input ws-mono-num"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayTarget(null)} className="ws-key">Cancel</button>
              <button type="submit" disabled={busy} className="ws-key ws-key-primary">
                {busy ? 'Recording...' : 'Confirm payment'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* View PDF Payslip Preview Modal */}
      <Modal
        open={Boolean(slipPreview)}
        title={
          slipPreview
            ? `Payslip Preview — ${slipPreview.record.internName || 'Student'} (${getMonthName(
                slipPreview.record.month
              )} ${slipPreview.record.year})`
            : 'Payslip preview'
        }
        subtitle={
          slipPreview
            ? `${slipPreview.record.internId} • Net Payable: ₹${Number(
                slipPreview.record.finalPayableAmount || 0
              ).toFixed(2)}`
            : ''
        }
        onClose={closeSlipPreview}
        maxWidth="max-w-4xl"
      >
        {slipPreview && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted ws-mono-num">{slipPreview.fileName}</span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={closeSlipPreview} className="ws-key text-xs">
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => slipPreview.doc.save(slipPreview.fileName)}
                  className="ws-key ws-key-primary text-xs"
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download PDF</span>
                </button>
              </div>
            </div>
            <iframe
              src={slipPreview.blobUrl}
              title="Payslip PDF preview"
              className="w-full h-[65vh] rounded-card border border-rule bg-paper-2"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
