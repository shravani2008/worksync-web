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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">Holiday calendar</h1>
          <p className="text-sm text-muted mt-1">
            Official holidays synchronized with Android and automatically excluded from leave day counts.
          </p>
        </div>
        <button type="button" onClick={() => setAddOpen(true)} className="ws-key ws-key-primary">
          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          <span>Add holiday</span>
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

      <div className="ws-surface overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-muted">Loading holiday calendar…</div>
        ) : holidays.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted">
            No official company holidays declared yet.
          </div>
        ) : (
          <div className="divide-y divide-rule">
            {holidays.map((h) => (
              <div
                key={h.holidayId || h.date}
                className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-paper-2 transition-colors duration-150"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="rounded-input border border-rule bg-paper-2 p-2 text-accent shrink-0">
                    <CalendarDays className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-medium text-ink truncate">{h.name}</div>
                    <div className="text-xs ws-mono-num text-muted">
                      {h.date} {(h.optional || h.isOptional) && '(Optional or restricted holiday)'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(h)}
                  className="ws-key ws-key-danger min-h-[32px] px-2.5 text-xs shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={addOpen} title="Add official company holiday" onClose={() => setAddOpen(false)} maxWidth="max-w-md">
        <form onSubmit={handleAdd} className="space-y-4">
          <div>
            <label htmlFor="hol-name" className="block text-xs font-medium text-ink-2 mb-1">
              Holiday name
            </label>
            <input
              id="hol-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Independence Day"
              className="ws-input"
            />
          </div>
          <div>
            <label htmlFor="hol-date" className="block text-xs font-medium text-ink-2 mb-1">
              Date (YYYY-MM-DD)
            </label>
            <input
              id="hol-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="ws-input"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-ink-2">
            <input
              type="checkbox"
              checked={isOptional}
              onChange={(e) => setIsOptional(e.target.checked)}
              className="h-4 w-4 rounded border-rule-2"
            />
            <span>Optional or restricted holiday</span>
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAddOpen(false)} className="ws-key">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="ws-key ws-key-primary">
              {busy ? 'Adding...' : 'Add holiday'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(deleteTarget)} title="Delete holiday" onClose={() => setDeleteTarget(null)} maxWidth="max-w-sm">
        <p className="text-sm text-ink-2">
          Remove <strong>{deleteTarget?.name} ({deleteTarget?.date})</strong> from company calendar?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setDeleteTarget(null)} className="ws-key">
            Cancel
          </button>
          <button type="button" disabled={busy} onClick={handleDelete} className="ws-key ws-key-danger">
            Delete
          </button>
        </div>
      </Modal>
    </div>
  );
}
