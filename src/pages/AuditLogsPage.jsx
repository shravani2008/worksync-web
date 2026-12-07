import { useEffect, useMemo, useState } from 'react';
import { ShieldCheck, Search, X } from 'lucide-react';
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
        <h1 className="font-display text-2xl font-semibold text-ink">Activity history (audit logs)</h1>
        <p className="text-sm text-muted mt-1">
          Immutable append-only record of every Admin action across Android and Web.
        </p>
      </div>

      {error && (
        <div role="alert" className="ws-surface border-error px-4 py-3 text-sm text-error">
          {error}
        </div>
      )}

      <div className="ws-surface p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Filter audit logs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by admin email, target ID, or description..."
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
          aria-label="Filter by action"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="ws-input w-auto"
        >
          {uniqueActions.map((act) => (
            <option key={act} value={act}>
              {act === 'ALL' ? 'All actions' : act}
            </option>
          ))}
        </select>

        <input
          type="date"
          aria-label="Filter by date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="ws-input w-auto"
        />
        {dateFilter && (
          <button type="button" onClick={() => setDateFilter('')} className="ws-key">
            All dates
          </button>
        )}
      </div>

      <div className="ws-surface overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-muted">Loading audit logs…</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted">
            No admin activity recorded yet matching your filter.
          </div>
        ) : (
          <div className="divide-y divide-rule">
            {filtered.map((log) => (
              <div
                key={log.logId}
                className="p-4 hover:bg-paper-2 flex items-start gap-3 transition-colors duration-150"
              >
                <span className="rounded-input border border-rule bg-paper-2 p-2 text-accent shrink-0 mt-0.5">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-accent ws-mono-num">
                      {log.action} ({log.targetEntity}: {log.targetId})
                    </span>
                    <span className="text-xs ws-mono-num text-muted">{formatDateTime(log.timestamp)}</span>
                  </div>
                  <p className="text-sm text-ink mt-1">{log.description}</p>
                  <div className="text-xs text-muted mt-1">
                    Actor: <span className="font-medium text-ink-2">{log.actorEmail || log.actorUid}</span>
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
