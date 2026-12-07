import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit3, CheckCircle, Power, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  deleteInternAndRevokeAccess,
  subscribeToInternById,
  updateInternStatus,
} from '../services/internService';
import { formatDate } from '../utils/dateTimeUtils';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

export default function InternDetailPage() {
  const { internId } = useParams();
  const navigate = useNavigate();
  const { adminUser } = useAuth();

  const [intern, setIntern] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [statusOpen, setStatusOpen] = useState(false);
  const [statusReason, setStatusReason] = useState('');

  const [completeOpen, setCompleteOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const unsub = subscribeToInternById(
      internId,
      (data) => {
        setIntern(data);
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [internId]);

  if (loading) return <div className="p-8 text-center text-sm text-muted">Loading profile…</div>;
  if (error || !intern) {
    return (
      <div className="w-full max-w-2xl ws-surface p-8 text-center space-y-3">
        <p className="text-sm font-medium text-error">{error || 'Student record not found.'}</p>
        <button type="button" onClick={() => navigate('/interns')} className="ws-key ws-key-primary">
          Back to team directory
        </button>
      </div>
    );
  }

  const currentStatus = String(intern.status || 'ACTIVE').toUpperCase();
  const targetToggleStatus = currentStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';

  const handleToggleStatus = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateInternStatus(intern.internId, targetToggleStatus, adminUser?.uid || 'ADMIN', statusReason);
      setStatusOpen(false);
      setToast(`Intern status updated to ${targetToggleStatus}.`);
    } catch (err) {
      setError(err?.message || 'Failed to update status.');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkCompleted = async () => {
    setBusy(true);
    try {
      await updateInternStatus(
        intern.internId,
        'COMPLETED',
        adminUser?.uid || 'ADMIN',
        'Internship period completed'
      );
      setCompleteOpen(false);
      setToast('Internship marked as COMPLETED.');
    } catch (err) {
      setError(err?.message || 'Failed to mark completed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteIntern = async () => {
    setBusy(true);
    try {
      await deleteInternAndRevokeAccess(intern.internId, adminUser?.uid || 'ADMIN');
      navigate('/interns');
    } catch (err) {
      setError(err?.message || 'Failed to delete student.');
      setBusy(false);
    }
  };

  return (
    <div className="w-full max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/interns')}
            aria-label="Back to team directory"
            className="ws-key px-2.5"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <div>
            <h1 className="font-display text-2xl font-semibold text-ink">Student profile</h1>
            <p className="text-xs text-muted mt-0.5">Team directory and enrollment details</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate(`/interns/${intern.internId}/edit`)}
          className="ws-key ws-key-primary"
        >
          <Edit3 className="h-4 w-4" aria-hidden="true" />
          <span>Edit student details</span>
        </button>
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

      {/* Profile Header */}
      <div className="ws-surface p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-ink">{intern.fullName}</h2>
          <div className="ws-mono-num text-sm font-medium text-accent mt-0.5">{intern.internId}</div>
          <div className="text-sm text-ink-2 mt-2">Department: {intern.departmentName}</div>
        </div>
        <StatusBadge status={currentStatus} />
      </div>

      {/* Contact & Terms */}
      <div className="ws-surface p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-ink border-b border-rule pb-2">
          Details and terms
        </h3>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs font-medium text-muted">Primary email</dt>
            <dd className="text-ink mt-0.5">{intern.email}</dd>
          </div>
          {intern.secondaryEmail && (
            <div>
              <dt className="text-xs font-medium text-muted">Alternate email</dt>
              <dd className="text-accent font-medium mt-0.5">{intern.secondaryEmail}</dd>
            </div>
          )}
          <div>
            <dt className="text-xs font-medium text-muted">Mobile number</dt>
            <dd className="text-ink ws-mono-num mt-0.5">{intern.mobileNumber || '-'}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-muted">Emergency leave balance</dt>
            <dd className="text-ink mt-0.5">{intern.emergencyLeaveBalance ?? 1} day(s) (Unpaid)</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs font-medium text-muted">Internship period</dt>
            <dd className="text-ink ws-mono-num mt-0.5">
              {formatDate(intern.startDate)} to {formatDate(intern.endDate)} ({intern.durationMonths || 1} months)
            </dd>
          </div>
        </dl>
      </div>

      {/* Action Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            setStatusReason('');
            setStatusOpen(true);
          }}
          className="ws-key min-h-[44px]"
        >
          <Power className="h-4 w-4" aria-hidden="true" />
          <span>
            {currentStatus === 'ACTIVE'
              ? 'Deactivate intern'
              : currentStatus === 'COMPLETED'
                ? 'Reactivate intern'
                : 'Activate intern'}
          </span>
        </button>

        {currentStatus !== 'COMPLETED' && (
          <button
            type="button"
            onClick={() => setCompleteOpen(true)}
            className="ws-key ws-key-primary min-h-[44px] whitespace-nowrap"
          >
            <CheckCircle className="h-4 w-4" aria-hidden="true" />
            <span>Mark internship completed</span>
          </button>
        )}

        {currentStatus === 'COMPLETED' && (
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="ws-key ws-key-danger min-h-[44px] whitespace-nowrap"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Delete student from directory</span>
          </button>
        )}
      </div>

      <Modal
        open={statusOpen}
        title={`${targetToggleStatus === 'ACTIVE' ? 'Activate' : 'Deactivate'} intern`}
        onClose={() => setStatusOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleToggleStatus} className="space-y-4">
          <p className="text-xs text-ink-2">
            Change <strong>{intern.fullName}</strong> status to <strong>{targetToggleStatus}</strong>?
          </p>
          <input
            type="text"
            aria-label="Status change reason"
            value={statusReason}
            onChange={(e) => setStatusReason(e.target.value)}
            placeholder="Reason for status change (optional)"
            className="ws-input"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setStatusOpen(false)} className="ws-key">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="ws-key ws-key-primary">
              {busy ? 'Saving...' : 'Confirm'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={completeOpen}
        title="Mark internship completed"
        onClose={() => setCompleteOpen(false)}
        maxWidth="max-w-md"
      >
        <p className="text-sm text-ink-2">
          Mark <strong>{intern.fullName}</strong> internship as <strong>COMPLETED</strong>? After completion, you can delete their profile from Team Directory to permanently deny app access.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setCompleteOpen(false)} className="ws-key">
            Cancel
          </button>
          <button type="button" disabled={busy} onClick={handleMarkCompleted} className="ws-key ws-key-primary">
            {busy ? 'Updating...' : 'Mark completed'}
          </button>
        </div>
      </Modal>

      <Modal
        open={deleteOpen}
        title="Delete student and deny access"
        onClose={() => setDeleteOpen(false)}
        maxWidth="max-w-md"
      >
        <div className="space-y-2 text-sm text-ink-2">
          <p>
            Remove <strong>{intern.fullName} ({intern.internId})</strong> from Team Directory?
          </p>
          <ul className="list-disc pl-5 text-xs space-y-1 text-muted">
            <li>They will be removed from the active Team Directory.</li>
            <li>Their Workplace 360 app access will be permanently denied immediately.</li>
            <li>Past attendance and payroll audit records remain safely preserved.</li>
          </ul>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setDeleteOpen(false)} className="ws-key">
            Cancel
          </button>
          <button type="button" disabled={busy} onClick={handleDeleteIntern} className="ws-key ws-key-danger">
            {busy ? 'Deleting...' : 'Delete and deny access'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
