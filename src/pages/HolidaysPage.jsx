import { useEffect, useState } from 'react';
import { CalendarPlus, Trash2, CalendarDays } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { addCompanyHoliday, deleteCompanyHoliday, subscribeToHolidays } from '../services/holidayService';
import Modal from '../components/Modal';

export default function HolidaysPage() {
  const { adminUser } = useAuth();
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [isOptional, setIsOptional] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const unsub = subscribeToHolidays(
      (list) => {
        setHolidays(list);
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await addCompanyHoliday({ name, date, isOptional }, adminUser?.uid || 'ADMIN');
      setAddOpen(false);
      setName('');
      setDate('');
      setIsOptional(false);
      setToast('Holiday added successfully.');
    } catch (err) {
      setError(err?.message || 'Failed to add holiday.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteCompanyHoliday(deleteTarget, adminUser?.uid || 'ADMIN');
      setDeleteTarget(null);
      setToast('Holiday deleted.');
    } catch (err) {
      setError(err?.message || 'Failed to delete holiday.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F172A]">Holiday Calendar</h2>
          <p className="text-sm text-[#475569]">
            Official holidays synchronized with Android and automatically excluded from leave day counts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#172554]"
        >
          <CalendarPlus className="h-4 w-4" /> Add Holiday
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

      <div className="rounded-2xl border border-[#CBD5E1] bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-[#475569]">Loading holiday calendar...</div>
        ) : holidays.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#475569]">
            No official company holidays declared yet.
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {holidays.map((h) => (
              <div key={h.holidayId || h.date} className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-[#F8FAFC]">
                <div className="flex items-center gap-3">
                  <span className="rounded-xl bg-[#DBEAFE] p-2.5 text-[#1E3A8A]">
                    <CalendarDays className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="font-semibold text-[#0F172A]">{h.name}</div>
                    <div className="text-xs font-mono text-[#475569]">
                      {h.date} {(h.optional || h.isOptional) && '• Optional / Restricted Holiday'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(h)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#FEE2E2] px-3 py-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-red-200"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={addOpen} title="Add Official Company Holiday" onClose={() => setAddOpen(false)} maxWidth="max-w-md">
        <form onSubmit={handleAdd} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Holiday Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Independence Day"
              className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Date (YYYY-MM-DD) *</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-[#334155]">
            <input
              type="checkbox"
              checked={isOptional}
              onChange={(e) => setIsOptional(e.target.checked)}
              className="h-4 w-4 rounded border-[#CBD5E1]"
            />
            Optional / Restricted Holiday
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAddOpen(false)} className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold">Cancel</button>
            <button type="submit" disabled={busy} className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white">
              {busy ? 'Adding...' : 'Add Holiday'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(deleteTarget)} title="Delete Holiday" onClose={() => setDeleteTarget(null)} maxWidth="max-w-sm">
        <p className="text-sm text-[#334155]">
          Remove <strong>{deleteTarget?.name} ({deleteTarget?.date})</strong> from company calendar?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setDeleteTarget(null)} className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold">Cancel</button>
          <button type="button" disabled={busy} onClick={handleDelete} className="rounded-xl bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white">Delete</button>
        </div>
      </Modal>
    </div>
  );
}
