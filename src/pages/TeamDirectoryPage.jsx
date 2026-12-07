import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, UserPlus, Edit3, Eye, X } from 'lucide-react';
import { subscribeToInterns } from '../services/internService';
import StatusBadge from '../components/StatusBadge';
import { INTERN_STATUSES } from '../config/constants';

export default function TeamDirectoryPage() {
  const navigate = useNavigate();
  const [interns, setInterns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    const unsub = subscribeToInterns(
      (list) => {
        setInterns(list);
        setLoading(false);
        setError('');
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return interns.filter((i) => {
      const st = String(i.status || 'ACTIVE').toUpperCase();
      if (statusFilter !== 'ALL' && st !== statusFilter) return false;
      if (!q) return true;
      const fields = [i.fullName, i.internId, i.departmentName, i.email, i.secondaryEmail, i.mobileNumber]
        .filter(Boolean)
        .map((v) => String(v).toLowerCase());
      return fields.some((f) => f.includes(q));
    });
  }, [interns, searchQuery, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">Team directory</h1>
          <p className="text-sm text-muted mt-1">
            Manage enrolled Digital Team students, edit details any time, or delete completed internships.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/interns/new')}
          className="ws-key ws-key-primary"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>Enroll new student</span>
        </button>
      </div>

      {/* Search & Status Filters */}
      <div className="ws-surface p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search
            className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search students"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, ID (DTE01...), department, primary or alternate email..."
            className="ws-input pl-9 pr-8"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-input p-1 text-muted hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Status filter">
          {['ALL', ...INTERN_STATUSES].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-input px-3 py-1.5 text-xs font-medium border transition-colors duration-150 ${
                statusFilter === st
                  ? 'bg-accent text-accent-ink border-accent-edge'
                  : 'bg-paper-2 text-ink-2 border-rule hover:bg-paper-3'
              }`}
            >
              {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="ws-surface border-error p-4 text-sm text-error">
          {error}
        </div>
      )}

      {/* Table (Rate column intentionally hidden visually) */}
      <div className="ws-surface overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-muted">Loading Team Directory…</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="font-display text-base font-medium text-ink">No matching students</div>
            <p className="text-sm text-muted">No enrolled students match the current filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm ws-table">
              <thead>
                <tr className="bg-paper-2">
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Enrollment ID</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Emails</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((intern) => (
                  <tr
                    key={intern.internId}
                    onClick={() => navigate(`/interns/${intern.internId}`)}
                    className="hover:bg-paper-2 cursor-pointer transition-colors duration-150"
                  >
                    <td className="px-4 py-3 font-medium text-ink whitespace-nowrap">
                      {intern.fullName}
                    </td>
                    <td className="px-4 py-3 ws-mono-num text-xs font-medium text-accent whitespace-nowrap">
                      {intern.internId}
                    </td>
                    <td className="px-4 py-3 text-ink-2">{intern.departmentName}</td>
                    <td className="px-4 py-3 text-xs text-ink-2">
                      <div>{intern.email}</div>
                      {intern.secondaryEmail && (
                        <div className="text-accent mt-0.5">+1: {intern.secondaryEmail}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs ws-mono-num text-ink-2 whitespace-nowrap">
                      {intern.mobileNumber || '-'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={intern.status || 'ACTIVE'} />
                    </td>
                    <td
                      className="px-4 py-3 text-right space-x-2 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => navigate(`/interns/${intern.internId}`)}
                        className="ws-key min-h-[30px] px-2.5 text-xs"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/interns/${intern.internId}/edit`)}
                        className="ws-key ws-key-primary min-h-[30px] px-2.5 text-xs"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
