import { useEffect, useMemo, useState } from 'react';
import { ShieldCheck, Search } from 'lucide-react';
import { subscribeToAuditLogs } from '../services/auditService';
import { formatDateString, formatDateTime } from '../utils/dateTimeUtils';

export default function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');

  useEffect(() => {
    const unsub = subscribeToAuditLogs(
      250,
      (list) => {
        setLogs(list);
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const uniqueActions = useMemo(() => {
    const set = new Set(logs.map((l) => l.action).filter(Boolean));
    return ['ALL', ...Array.from(set).sort()];
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (actionFilter !== 'ALL' && l.action !== actionFilter) return false;
      if (dateFilter && formatDateString(l.timestamp) !== dateFilter) return false;
      if (!q) return true;
      return (
        (l.actorEmail || '').toLowerCase().includes(q) ||
        (l.action || '').toLowerCase().includes(q) ||
        (l.targetId || '').toLowerCase().includes(q) ||
        (l.description || '').toLowerCase().includes(q)
      );
    });
  }, [logs, actionFilter, dateFilter, search]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-[#0F172A]">Activity History (Audit Logs)</h2>
        <p className="text-sm text-[#475569]">
          Immutable append-only record of every Admin action across Android and Web.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#B91C1C]">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by admin email, target ID, or description..."
            className="w-full rounded-xl border border-[#CBD5E1] pl-9 pr-3 py-1.5 text-sm"
          />
        </div>

        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm"
        >
          {uniqueActions.map((act) => (
            <option key={act} value={act}>
              {act === 'ALL' ? 'All Actions' : act}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-xl border border-[#CBD5E1] px-3 py-1.5 text-sm"
        />
        {dateFilter && (
          <button
            type="button"
            onClick={() => setDateFilter('')}
            className="rounded-xl border border-[#CBD5E1] px-3 py-1.5 text-xs font-semibold"
          >
            All Dates
          </button>
        )}
      </div>

      <div className="rounded-2xl border border-[#CBD5E1] bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-[#475569]">Loading audit logs...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#475569]">
            No admin activity recorded yet matching your filter.
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {filtered.map((log) => (
              <div key={log.logId} className="p-4 hover:bg-[#F8FAFC] flex items-start gap-3">
                <span className="rounded-lg bg-[#DBEAFE] p-2 text-[#1E3A8A] shrink-0 mt-0.5">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-[#1E3A8A]">
                      {log.action} • {log.targetEntity} ({log.targetId})
                    </span>
                    <span className="text-xs text-[#64748B]">{formatDateTime(log.timestamp)}</span>
                  </div>
                  <p className="text-sm text-[#0F172A] mt-1">{log.description}</p>
                  <div className="text-xs text-[#475569] mt-1">
                    Actor: <span className="font-medium">{log.actorEmail || log.actorUid}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
