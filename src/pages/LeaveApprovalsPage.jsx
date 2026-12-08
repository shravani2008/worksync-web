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
  const [tab, setTab] = useState('PENDING');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [reviewModal, setReviewModal] = useState(null);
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
      const normalizedType =
        String(lr.leaveType || 'UNPAID').toUpperCase() === 'EMERGENCY' ? 'EMERGENCY' : 'UNPAID';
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
      setToast('Leave decision saved and synced to student.');
    } catch (err) {
      setModalError(err?.message || 'Error updating leave request.');
    } finally {
      setSubmitting(false);
    }
  };

  const pendingCount = leaves.filter((l) => String(l.status).toUpperCase() === 'PENDING').length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold text-ink">Leave approvals</h1>
        <p className="text-sm text-muted mt-1">
          Review Unpaid and Emergency leave applications. Approved leaves generate 0 payable hours (₹0 allowance).
        </p>
      </div>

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

      {/* Tabs & Filters */}
      <div className="ws-surface p-3 flex flex-wrap items-center gap-2.5">
        <div className="inline-flex rounded-input border border-rule bg-paper-2 p-0.5" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'PENDING'}
            onClick={() => setTab('PENDING')}
            className={`rounded-input px-4 py-1.5 text-xs font-medium transition-colors duration-150 ${
              tab === 'PENDING' ? 'bg-accent text-accent-ink' : 'text-ink-2 hover:text-ink'
            }`}
          >
            Pending ({pendingCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'HISTORY'}
            onClick={() => setTab('HISTORY')}
            className={`rounded-input px-4 py-1.5 text-xs font-medium transition-colors duration-150 ${
              tab === 'HISTORY' ? 'bg-accent text-accent-ink' : 'text-ink-2 hover:text-ink'
            }`}
          >
            Reviewed history
          </button>
        </div>

        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search leave requests"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student or reason..."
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

        <select
          aria-label="Filter by leave type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="ws-input w-auto"
        >
          <option value="ALL">All leave types</option>
          <option value="UNPAID">Unpaid leave</option>
          <option value="EMERGENCY">Emergency leave</option>
        </select>
      </div>

      {/* Leave List */}
      <div className="ws-surface divide-y divide-rule overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-muted">Loading leave applications…</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted">
            {tab === 'HISTORY'
              ? 'No reviewed leave history yet.'
              : 'No pending leave applications to review.'}
          </div>
        ) : (
          filtered.map((req) => {
            const isPending = String(req.status).toUpperCase() === 'PENDING';
            const isEmergency = String(req.leaveType || 'UNPAID').toUpperCase() === 'EMERGENCY';
            return (
              <div
                key={req.requestId}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-paper-2 transition-colors duration-150"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">
                      {req.internName ? `${req.internName} (${req.internId})` : req.internId}
                    </span>
                    <StatusBadge
                      status={isEmergency ? 'EMERGENCY' : 'UNPAID'}
                      label={isEmergency ? 'Emergency leave' : 'Unpaid leave'}
                    />
                    <StatusBadge status={req.status} />
                  </div>
                  <div className="text-xs ws-mono-num font-medium text-accent">
                    {formatDate(req.startDate)} to {formatDate(req.endDate)} ({req.totalDays}{' '}
                    {req.totalDays === 1 ? 'day' : 'days'})
                  </div>
                  <p className="text-sm text-ink-2">{req.reason}</p>
                  {!isPending && req.adminRemarks && (
                    <p className="text-xs text-muted">Admin note: {req.adminRemarks}</p>
                  )}
                </div>

                {isPending && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenReview(req, 'APPROVED')}
                      className="ws-key ws-key-primary min-h-[34px] text-xs"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenReview(req, 'REJECTED')}
                      className="ws-key ws-key-danger min-h-[34px] text-xs"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reject</span>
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
        title={reviewModal?.action === 'APPROVED' ? 'Approve leave request' : 'Reject leave request'}
        onClose={() => setReviewModal(null)}
        maxWidth="max-w-md"
      >
        {reviewModal && (
          <form onSubmit={handleSubmitReview} className="space-y-4">
            <p className="text-sm text-ink-2">
              {reviewModal.action === 'APPROVED' ? 'Approve' : 'Reject'}{' '}
              <strong>{reviewModal.request.totalDays} day(s)</strong> leave for{' '}
              <strong>{reviewModal.request.internName || reviewModal.request.internId}</strong>?
            </p>
            {modalError && (
              <div role="alert" className="rounded-input border border-error p-3 text-xs text-error">
                {modalError}
              </div>
            )}
            <div>
              <label htmlFor="lv-remarks" className="block text-xs font-medium text-ink-2 mb-1">
                {reviewModal.action === 'REJECTED'
                  ? 'Reason for rejection (mandatory)'
                  : 'Approval remarks (optional)'}
              </label>
              <textarea
                id="lv-remarks"
                rows={3}
                required={reviewModal.action === 'REJECTED'}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={
                  reviewModal.action === 'REJECTED'
                    ? 'Enter rejection reason...'
                    : 'Optional remarks...'
                }
                className="ws-input"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReviewModal(null)} className="ws-key">
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={reviewModal.action === 'APPROVED' ? 'ws-key ws-key-primary' : 'ws-key ws-key-danger'}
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
