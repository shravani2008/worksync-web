import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit3, IndianRupee, CheckCircle, Power, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  deleteInternAndRevokeAccess,
  subscribeToInternById,
  updateInternHourlyRate,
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

  // Dialog states
  const [rateOpen, setRateOpen] = useState(false);
  const [newRate, setNewRate] = useState('');
  const [rateReason, setRateReason] = useState('');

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

  if (loading) return <div className="p-8 text-center text-sm text-[#475569]">Loading profile...</div>;
  if (error || !intern) {
    return (
      <div className="w-full max-w-2xl rounded-2xl border border-[#CBD5E1] bg-white p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-[#B91C1C]">{error || 'Student record not found.'}</p>
        <button
          type="button"
          onClick={() => navigate('/interns')}
          className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white"
        >
          Back to Team Directory
        </button>
      </div>
    );
  }

  const currentStatus = String(intern.status || 'ACTIVE').toUpperCase();
  const targetToggleStatus = currentStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';

  const handleRateUpdate = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateInternHourlyRate(intern.internId, newRate, adminUser?.uid || 'ADMIN', rateReason);
      setRateOpen(false);
      setToast('Hourly rate updated successfully.');
    } catch (err) {
      setError(err?.message || 'Failed to update hourly rate.');
    } finally {
      setBusy(false);
    }
  };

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
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/interns')}
            className="rounded-xl border border-[#CBD5E1] bg-white p-2 text-[#334155] hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h2 className="text-2xl font-bold text-[#0F172A]">Student Profile</h2>
            <p className="text-xs text-[#475569]">Team Directory & Enrollment Details</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate(`/interns/${intern.internId}/edit`)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#172554]"
        >
          <Edit3 className="h-4 w-4" /> Edit Student Details
        </button>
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

      {/* Profile Header Card */}
      <div className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-bold text-[#0F172A]">{intern.fullName}</h3>
          <div className="font-mono text-sm font-semibold text-[#1E3A8A] mt-0.5">{intern.internId}</div>
          <div className="text-sm text-[#475569] mt-2">Department: {intern.departmentName}</div>
        </div>
        <StatusBadge status={currentStatus} />
      </div>

      {/* Contact & Terms Card */}
      <div className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xs space-y-4">
        <h4 className="text-base font-bold text-[#0F172A]">Details & Terms</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <div className="text-xs font-semibold text-[#475569]">Primary Email</div>
            <div className="text-[#0F172A] mt-0.5">{intern.email}</div>
          </div>
          {intern.secondaryEmail && (
            <div>
              <div className="text-xs font-semibold text-[#475569]">Alternate Email (+1)</div>
              <div className="text-[#0F766E] font-medium mt-0.5">{intern.secondaryEmail}</div>
            </div>
          )}
          <div>
            <div className="text-xs font-semibold text-[#475569]">Mobile Number</div>
            <div className="text-[#0F172A] mt-0.5">{intern.mobileNumber || '-'}</div>
          </div>
          <div>
            <div className="text-xs font-semibold text-[#475569]">Emergency Leave Balance</div>
            <div className="text-[#0F172A] mt-0.5">{intern.emergencyLeaveBalance ?? 1} Day(s) (Unpaid)</div>
          </div>
          <div className="sm:col-span-2">
            <div className="text-xs font-semibold text-[#475569]">Internship Period</div>
            <div className="text-[#0F172A] mt-0.5">
              {formatDate(intern.startDate)} - {formatDate(intern.endDate)} ({intern.durationMonths || 1} Months)
            </div>
          </div>
          <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E8F0] pt-4">
            <div>
              <div className="text-xs font-semibold text-[#475569]">Hourly Rate</div>
              <div className="text-2xl font-bold text-[#1E3A8A]">
                ₹{Number(intern.hourlyRate || 0).toFixed(1)} / hour
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setNewRate(String(intern.hourlyRate || 70));
                setRateReason('');
                setRateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E3A8A] px-3.5 py-2 text-xs font-semibold text-[#1E3A8A] hover:bg-[#DBEAFE]/40"
            >
              <IndianRupee className="h-3.5 w-3.5" /> Change Hourly Rate
            </button>
          </div>
        </div>
      </div>

      {/* Action Controls matching InternDetailActivity */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            setStatusReason('');
            setStatusOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 text-sm font-semibold text-[#0F172A] hover:bg-slate-50"
        >
          <Power className="h-4 w-4" />
          {currentStatus === 'ACTIVE'
            ? 'Deactivate Intern'
            : currentStatus === 'COMPLETED'
              ? 'Reactivate Intern'
              : 'Activate Intern'}
        </button>

        {currentStatus !== 'COMPLETED' && (
          <button
            type="button"
            onClick={() => setCompleteOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#1E3A8A] bg-[#DBEAFE]/50 px-4 py-3 text-sm font-semibold text-[#1E3A8A] hover:bg-[#DBEAFE]"
          >
            <CheckCircle className="h-4 w-4" /> Mark Internship Completed
          </button>
        )}

        {currentStatus === 'COMPLETED' && (
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FEE2E2] px-4 py-3 text-sm font-semibold text-[#B91C1C] hover:bg-red-200 border border-red-200"
          >
            <Trash2 className="h-4 w-4" /> Delete Student from Team Directory
          </button>
        )}
      </div>

      {/* Modals */}
      <Modal open={rateOpen} title="Change Hourly Rate" onClose={() => setRateOpen(false)} maxWidth="max-w-md">
        <form onSubmit={handleRateUpdate} className="space-y-4">
          <p className="text-xs text-[#475569]">
            Update rate for <strong>{intern.fullName}</strong>. Historical attendance retains its original applicable rate.
          </p>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">New Hourly Rate (₹) *</label>
            <input
              type="number"
              step="0.5"
              min="1"
              required
              value={newRate}
              onChange={(e) => setNewRate(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Mandatory Reason *</label>
            <input
              type="text"
              required
              value={rateReason}
              onChange={(e) => setRateReason(e.target.value)}
              placeholder="e.g. Performance milestone increment"
              className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRateOpen(false)} className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={busy} className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white">
              {busy ? 'Updating...' : 'Update Rate'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={statusOpen}
        title={`${targetToggleStatus === 'ACTIVE' ? 'Activate' : 'Deactivate'} Intern`}
        onClose={() => setStatusOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleToggleStatus} className="space-y-4">
          <p className="text-xs text-[#475569]">
            Change <strong>{intern.fullName}</strong>&apos;s status to <strong>{targetToggleStatus}</strong>?
          </p>
          <input
            type="text"
            value={statusReason}
            onChange={(e) => setStatusReason(e.target.value)}
            placeholder="Reason for status change (optional)"
            className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setStatusOpen(false)} className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={busy} className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white">
              {busy ? 'Saving...' : 'Confirm'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={completeOpen} title="Mark Internship Completed" onClose={() => setCompleteOpen(false)} maxWidth="max-w-md">
        <p className="text-sm text-[#334155]">
          Mark <strong>{intern.fullName}</strong>&apos;s internship as <strong>COMPLETED</strong>? After completion, you can delete their profile from Team Directory to permanently deny app access.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setCompleteOpen(false)} className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold">Cancel</button>
          <button type="button" disabled={busy} onClick={handleMarkCompleted} className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white">
            {busy ? 'Updating...' : 'Mark Completed'}
          </button>
        </div>
      </Modal>

      <Modal open={deleteOpen} title="Delete Student & Deny Access" onClose={() => setDeleteOpen(false)} maxWidth="max-w-md">
        <div className="space-y-2 text-sm text-[#334155]">
          <p>Remove <strong>{intern.fullName} ({intern.internId})</strong> from Team Directory?</p>
          <ul className="list-disc pl-5 text-xs space-y-1 text-[#475569]">
            <li>They will be removed from the active Team Directory.</li>
            <li>Their WorkSync app access will be permanently denied immediately.</li>
            <li>Past attendance and payroll audit records remain safely preserved.</li>
          </ul>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setDeleteOpen(false)} className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold">Cancel</button>
          <button type="button" disabled={busy} onClick={handleDeleteIntern} className="rounded-xl bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white">
            {busy ? 'Deleting...' : 'Delete & Deny Access'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
