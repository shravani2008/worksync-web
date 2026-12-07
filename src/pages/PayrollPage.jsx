import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calculator,
  Check,
  DollarSign,
  SlidersHorizontal,
  FileDown,
  AlertTriangle,
  Search,
  X,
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
import { generateIndividualPayslipPdf } from '../services/exportService';
import { calculateAverageDailyHours, isPayrollFinalized } from '../domain/calculators';
import { formatDate, getCurrentIstYearMonth, getMonthDateRange, getMonthName } from '../utils/dateTimeUtils';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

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
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [approveTarget, setApproveTarget] = useState(null);
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [payTarget, setPayTarget] = useState(null);
  const [payRef, setPayRef] = useState('');
  const [modalError, setModalError] = useState('');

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
    const handleDownloadSlip = async (r) => {
    try {
      const { monthStart, monthEnd } = getMonthDateRange(r.year || ym.year, r.month || ym.month);
      let monthAtt = [];
      if (db && r.internId) {
        const snap = await getDocs(
          query(collection(db, COLLECTIONS.ATTENDANCE), where('internId', '==', r.internId))
        );
        monthAtt = snap.docs
          .map((d) => ({ ...d.data(), attendanceId: d.id }))
          .filter((a) => a.date && a.date >= monthStart && a.date <= monthEnd);
      }
      generateIndividualPayslipPdf(r, monthAtt);
    } catch {
      generateIndividualPayslipPdf(r, []);
    }
  };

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

  const totalPayable = records.reduce((sum, r) => sum + Number(r.finalPayableAmount || 0), 0);
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredRecords = normalizedQuery
    ? records.filter((r) =>
        [r.internName, r.internId, r.departmentName, r.payrollStatus]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(normalizedQuery))
      )
    : records;

  const handleDownloadSlip = async (r) => {
    try {
      const { monthStart, monthEnd } = getMonthDateRange(r.year || ym.year, r.month || ym.month);
      let monthAtt = [];
      if (db && r.internId) {
        const snap = await getDocs(
          query(collection(db, COLLECTIONS.ATTENDANCE), where('internId', '==', r.internId))
        );
        monthAtt = snap.docs
          .map((d) => ({ ...d.data(), attendanceId: d.id }))
          .filter((a) => a.date && a.date >= monthStart && a.date <= monthEnd);
      }
      generateIndividualPayslipPdf(r, monthAtt);
    } catch {
      generateIndividualPayslipPdf(r, []);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F172A]">Payroll Control</h2>
          <p className="text-sm text-[#475569]">
            Payable = Sum of Daily Hours × Daily Work-Type Rate + Authorized Adjustments (₹0 on leave days).
          </p>
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={handleGenerateBatch}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#172554] disabled:opacity-60 shadow-xs"
        >
          <Calculator className="h-4 w-4" />
          {generating ? 'Calculating...' : 'Calculate Monthly Stipends'}
        </button>
      </div>

      {/* Period Navigation & Summary Banner matching ActivityPayrollManagementBinding */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-xs flex items-center justify-between">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="rounded-xl border border-[#CBD5E1] p-2 hover:bg-slate-100"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="text-center">
            <div className="text-[11px] uppercase font-semibold text-[#475569]">Billing Month</div>
            <div className="text-base font-bold text-[#0F172A]">
              {getMonthName(ym.month)} {ym.year}
            </div>
          </div>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="rounded-xl border border-[#CBD5E1] p-2 hover:bg-slate-100"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-xs">
          <div className="text-xs font-semibold text-[#475569]">Generated Slips</div>
          <div className="text-2xl font-bold text-[#0F172A] mt-1">{records.length}</div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-[#DCFCE7]/70 p-4 shadow-xs">
          <div className="text-xs font-semibold text-[#15803D]">Total Team Stipend Payable</div>
          <div className="text-2xl font-bold text-[#15803D] mt-1">₹ {totalPayable.toFixed(2)}</div>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-[#DCFCE7] px-4 py-3 text-sm font-semibold text-[#15803D]">
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* Search Interns in Monthly Payroll */}
      <div className="rounded-2xl border border-[#CBD5E1] bg-white p-3.5 shadow-xs">
        <div className="relative flex items-center">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search student by name, enrollment ID (DTE01...), department, or status..."
            className="w-full rounded-xl border border-[#CBD5E1] pl-9 pr-9 py-2 text-sm text-[#0F172A] focus:border-[#1E3A8A] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear payroll search"
              className="absolute right-2.5 rounded-md p-1 text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Payroll List / Table */}
      <div className="rounded-2xl border border-[#CBD5E1] bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-[#475569]">Loading payroll statements...</div>
        ) : records.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#475569]">
            No payroll records generated for {getMonthName(ym.month)} {ym.year}. Click{' '}
            <strong>Calculate Monthly Stipends</strong> above.
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#475569]">
            No students matching "{searchQuery}" in {getMonthName(ym.month)} {ym.year}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold uppercase text-[#475569]">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Days</th>
                  <th className="px-4 py-3">Hours / Avg</th>
                  <th className="px-4 py-3">Gross</th>
                  <th className="px-4 py-3">Adjustments</th>
                  <th className="px-4 py-3">Net Payable</th>
                  <th className="px-4 py-3">Status & Payment</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredRecords.map((r) => {
                  const finalized = isPayrollFinalized(r.payrollStatus);
                  const anomalyBlocked = Boolean(r.hasRateAnomalies || r.payrollStatus === 'PENDING_ADMIN_REVIEW');
                  const avgHrs = calculateAverageDailyHours(r.totalWorkingHours, r.totalAttendanceDays);
                  return (
                    <tr key={r.payrollId} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#0F172A]">{r.internName || 'Student'}</div>
                        <div className="text-xs font-mono text-[#475569]">
                          {r.internId} • {r.departmentName}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-[#0F172A]">
                        {r.totalAttendanceDays || 0}d
                      </td>
                      <td className="px-4 py-3 text-xs text-[#334155]">
                        <div className="font-semibold">{Number(r.totalWorkingHours || 0).toFixed(2)}h</div>
                        <div className="text-[#64748B]">Avg {avgHrs.toFixed(2)}h/d</div>
                        {r.rateBreakdown && (
                          <div className="text-[11px] font-medium text-[#1E3A8A] mt-0.5 max-w-[240px]">
                            {r.rateBreakdown}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-[#334155]">
                        ₹ {Number(r.grossEarnings || 0).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {r.adjustments ? (
                          <div>
                            <span className={r.adjustments > 0 ? 'font-semibold text-[#15803D]' : 'font-semibold text-[#B91C1C]'}>
                              {r.adjustments > 0 ? '+' : ''}₹ {Number(r.adjustments).toFixed(2)}
                            </span>
                            {r.adjustmentReason && (
                              <div className="text-[11px] text-[#64748B] max-w-[160px] truncate" title={r.adjustmentReason}>
                                {r.adjustmentReason}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#64748B]">₹ 0.00</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#1E3A8A]">
                        ₹ {Number(r.finalPayableAmount || 0).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 space-y-1">
                        <StatusBadge status={r.payrollStatus} />
                        {anomalyBlocked && (
                          <div className="flex items-center gap-1 text-[11px] font-semibold text-[#B91C1C]">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            {Math.max(1, r.rateAnomalyCount || 0)} rate anomaly
                          </div>
                        )}
                        {r.paymentReference && (
                          <div className="text-[11px] text-[#15803D] font-mono">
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
                              className="inline-flex items-center gap-1 rounded-lg bg-[#DBEAFE] px-2.5 py-1.5 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-200"
                            >
                              <Check className="h-3.5 w-3.5" /> Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setModalError('');
                                setAdjAmount('');
                                setAdjReason('');
                                setAdjustTarget(r);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs font-semibold text-[#334155] hover:bg-slate-100"
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" /> Adjust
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
                            className="inline-flex items-center gap-1 rounded-lg bg-[#15803D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            <DollarSign className="h-3.5 w-3.5" /> Mark Paid
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDownloadSlip(r)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                        >
                          <FileDown className="h-3.5 w-3.5" /> Slip PDF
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
      <Modal open={Boolean(approveTarget)} title="Approve Payroll Statement" onClose={() => setApproveTarget(null)} maxWidth="max-w-md">
        {approveTarget && (
          <div className="space-y-4">
            <p className="text-sm text-[#334155]">
              Approve statement for <strong>{approveTarget.internName} ({approveTarget.internId})</strong> with net payable{' '}
              <strong>₹ {Number(approveTarget.finalPayableAmount || 0).toFixed(2)}</strong>?
            </p>
            {modalError && <div className="rounded-xl bg-red-50 p-3 text-xs text-[#B91C1C]">{modalError}</div>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setApproveTarget(null)} className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="button" disabled={busy} onClick={handleConfirmApprove} className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white">
                {busy ? 'Approving...' : 'Approve'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Adjust Modal */}
      <Modal open={Boolean(adjustTarget)} title="Apply Stipend Bonus / Cut" onClose={() => setAdjustTarget(null)} maxWidth="max-w-md">
        {adjustTarget && (
          <form onSubmit={handleConfirmAdjust} className="space-y-4">
            <p className="text-xs text-[#475569]">
              Add positive bonus (e.g. 500) or negative deduction (e.g. -200) for <strong>{adjustTarget.internName}</strong>.
            </p>
            {modalError && <div className="rounded-xl bg-red-50 p-3 text-xs text-[#B91C1C]">{modalError}</div>}
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">Adjustment Amount (₹) *</label>
              <input
                type="number"
                step="0.5"
                required
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
                placeholder="+500 or -200"
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">Reason for Adjustment *</label>
              <input
                type="text"
                required
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="Mandatory explanation..."
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdjustTarget(null)} className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white">
                {busy ? 'Applying...' : 'Apply'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Record Payment Modal */}
      <Modal open={Boolean(payTarget)} title="Record Payment Disbursement" onClose={() => setPayTarget(null)} maxWidth="max-w-md">
        {payTarget && (
          <form onSubmit={handleConfirmPayment} className="space-y-4">
            <p className="text-sm text-[#334155]">
              Mark <strong>₹ {Number(payTarget.finalPayableAmount || 0).toFixed(2)}</strong> as PAID to{' '}
              <strong>{payTarget.internName}</strong>?
            </p>
            {modalError && <div className="rounded-xl bg-red-50 p-3 text-xs text-[#B91C1C]">{modalError}</div>}
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Bank UTR / Transaction / Cheque Reference *
              </label>
              <input
                type="text"
                required
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="e.g. UTR9381283849"
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm uppercase"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayTarget(null)} className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white">
                {busy ? 'Recording...' : 'Confirm Payment'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
