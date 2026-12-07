import { useEffect, useMemo, useState } from 'react';
import { Check, X, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { reviewLeaveRequest, subscribeToAdminLeaves } from '../services/leaveService';
import { formatDate } from '../utils/dateTimeUtils';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

export default function LeaveApprovalsPage() {
  const { adminUser } = useAuth();
  const [leaves, setLeaves] = useState([]);
  const [tab, setTab] = useState('PENDING'); // PENDING | HISTORY
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [reviewModal, setReviewModal] = useState(null); // { request, action: 'APPROVED' | 'REJECTED' }
  const [remarks, setRemarks] = useState('');
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const unsub = subscribeToAdminLeaves(
      (list) => {
        setLeaves(list);
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leaves.filter((lr) => {
      const isPending = String(lr.status || 'PENDING').toUpperCase() === 'PENDING';
      if (tab === 'PENDING' && !isPending) return false;
      if (tab === 'HISTORY' && isPending) return false;
      const normalizedType = String(lr.leaveType || 'UNPAID').toUpperCase() === 'EMERGENCY' ? 'EMERGENCY' : 'UNPAID';
      if (typeFilter !== 'ALL' && normalizedType !== typeFilter) return false;
      if (!q) return true;
      return (
        (lr.internName || '').toLowerCase().includes(q) ||
        (lr.internId || '').toLowerCase().includes(q) ||
        (lr.reason || '').toLowerCase().includes(q)
      );
    });
  }, [leaves, tab, typeFilter, search]);

  const handleOpenReview = (request, action) => {
    setReviewModal({ request, action });
    setRemarks('');
    setModalError('');
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewModal) return;
    setModalError('');
    setSubmitting(true);
    try {
      await reviewLeaveRequest(
        reviewModal.request.requestId,
        reviewModal.action,
        remarks,
        adminUser?.uid || 'ADMIN'
      );
      setReviewModal(null);
      setToast('Leave decision saved & synced to student.');
    } catch (err) {
      setModalError(err?.message || 'Error updating leave request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-[#0F172A]">Leave Approvals</h2>
        <p className="text-sm text-[#475569]">
          Review Unpaid and Emergency leave applications. Approved leaves generate 0 payable hours (₹0 allowance).
        </p>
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

      {/* Tabs & Filters */}
      <div className="rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-xs flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-xl bg-[#F1F5F9] p-1">
          <button
            type="button"
            onClick={() => setTab('PENDING')}
            className={`rounded-lg px-4 py-1.5 text-xs font-bold transition ${
              tab === 'PENDING' ? 'bg-[#1E3A8A] text-white' : 'text-[#334155]'
            }`}
          >
            Pending ({leaves.filter((l) => String(l.status).toUpperCase() === 'PENDING').length})
          </button>
          <button
            type="button"
            onClick={() => setTab('HISTORY')}
            className={`rounded-lg px-4 py-1.5 text-xs font-bold transition ${
              tab === 'HISTORY' ? 'bg-[#1E3A8A] text-white' : 'text-[#334155]'
            }`}
          >
            Reviewed History
          </button>
        </div>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student or reason..."
            className="w-full rounded-xl border border-[#CBD5E1] pl-9 pr-3 py-1.5 text-sm"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm"
        >
          <option value="ALL">All Leave Types</option>
          <option value="UNPAID">Unpaid Leave</option>
          <option value="EMERGENCY">Emergency Leave</option>
        </select>
      </div>

      {/* Cards / Table */}
      <div className="space-y-3">
        {loading ? (
          <div className="rounded-2xl border border-[#CBD5E1] bg-white p-10 text-center text-sm text-[#475569]">
            Loading leave applications...
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#CBD5E1] bg-white p-10 text-center text-sm text-[#475569]">
            {tab === 'HISTORY'
              ? 'No reviewed leave history yet.'
              : 'No pending leave applications to review.'}
          </div>
        ) : (
          filtered.map((req) => {
            const isPending = String(req.status).toUpperCase() === 'PENDING';
            const leaveTypeLabel =
              String(req.leaveType || 'UNPAID').toUpperCase() === 'EMERGENCY'
                ? 'EMERGENCY LEAVE'
                : 'UNPAID LEAVE';
            return (
              <div
                key={req.requestId}
                className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#0F172A]">
                      {req.internName ? `${req.internName} (${req.internId})` : req.internId}
                    </span>
                    <StatusBadge
                      status={leaveTypeLabel.startsWith('EMERGENCY') ? 'EMERGENCY' : 'UNPAID'}
                      label={leaveTypeLabel}
                    />
                    <StatusBadge status={req.status} />
                  </div>
                  <div className="text-sm font-semibold text-[#1E3A8A]">
                    {formatDate(req.startDate)} – {formatDate(req.endDate)} ({req.totalDays}{' '}
                    {req.totalDays === 1 ? 'Day' : 'Days'})
                  </div>
                  <p className="text-sm text-[#334155]">{req.reason}</p>
                  {!isPending && req.adminRemarks && (
                    <p className="text-xs text-[#475569] italic">Admin Note: {req.adminRemarks}</p>
                  )}
                </div>

                {isPending && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenReview(req, 'APPROVED')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <Check className="h-4 w-4" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenReview(req, 'REJECTED')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#FEE2E2] px-4 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-red-200"
                    >
                      <X className="h-4 w-4" /> Reject
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <Modal
        open={Boolean(reviewModal)}
        title={reviewModal?.action === 'APPROVED' ? 'Approve Leave Request' : 'Reject Leave Request'}
        onClose={() => setReviewModal(null)}
        maxWidth="max-w-md"
      >
        {reviewModal && (
          <form onSubmit={handleSubmitReview} className="space-y-4">
            <p className="text-sm text-[#334155]">
              {reviewModal.action === 'APPROVED' ? 'Approve' : 'Reject'}{' '}
              <strong>{reviewModal.request.totalDays} day(s)</strong> leave for{' '}
              <strong>{reviewModal.request.internName || reviewModal.request.internId}</strong>?
            </p>
            {modalError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-[#B91C1C]">
                {modalError}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {reviewModal.action === 'REJECTED'
                  ? 'Reason for Rejection (Mandatory) *'
                  : 'Approval Remarks (Optional)'}
              </label>
              <textarea
                rows={3}
                required={reviewModal.action === 'REJECTED'}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={
                  reviewModal.action === 'REJECTED'
                    ? 'Enter rejection reason...'
                    : 'Optional remarks...'
                }
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewModal(null)}
                className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`rounded-xl px-4 py-2 text-xs font-semibold text-white ${
                  reviewModal.action === 'APPROVED'
                    ? 'bg-[#15803D] hover:bg-emerald-800'
                    : 'bg-[#B91C1C] hover:bg-red-800'
                }`}
              >
                {submitting
                  ? 'Saving...'
                  : reviewModal.action === 'APPROVED'
                    ? 'Approve'
                    : 'Reject'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
