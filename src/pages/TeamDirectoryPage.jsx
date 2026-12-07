import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, UserPlus, Edit3, Eye } from 'lucide-react';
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F172A]">Team Directory</h2>
          <p className="text-sm text-[#475569]">
            Manage enrolled Digital Team students, edit details any time, or delete completed internships.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/interns/new')}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#172554] shadow-xs"
        >
          <UserPlus className="h-4 w-4" />
          Enroll New Student
        </button>
      </div>

      {/* Search & Status Filters */}
      <div className="rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, ID (DTE01...), department, primary or alternate email..."
              className="w-full rounded-xl border border-[#CBD5E1] pl-9 pr-3 py-2 text-sm text-[#0F172A] focus:border-[#1E3A8A] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {['ALL', ...INTERN_STATUSES].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === st
                    ? 'bg-[#1E3A8A] text-white'
                    : 'bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="rounded-2xl border border-[#CBD5E1] bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-[#475569]">Loading Team Directory...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#475569]">
            No enrolled students match the current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold uppercase text-[#475569]">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Enrollment ID</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Emails</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">Rate</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filtered.map((intern) => (
                  <tr
                    key={intern.internId}
                    onClick={() => navigate(`/interns/${intern.internId}`)}
                    className="hover:bg-[#F8FAFC] cursor-pointer transition"
                  >
                    <td className="px-4 py-3 font-semibold text-[#0F172A]">{intern.fullName}</td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1E3A8A]">
                      {intern.internId}
                    </td>
                    <td className="px-4 py-3 text-[#334155]">{intern.departmentName}</td>
                    <td className="px-4 py-3 text-xs text-[#334155]">
                      <div>{intern.email}</div>
                      {intern.secondaryEmail && (
                        <div className="text-[#0F766E] mt-0.5">+1: {intern.secondaryEmail}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#334155]">{intern.mobileNumber || '-'}</td>
                    <td className="px-4 py-3 font-semibold text-[#0F172A]">
                      ₹{Number(intern.hourlyRate || 0).toFixed(1)}/hr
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
                        className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-xs font-semibold text-[#334155] hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/interns/${intern.internId}/edit`)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#DBEAFE] px-2.5 py-1 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-200"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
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
