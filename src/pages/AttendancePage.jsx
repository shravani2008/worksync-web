import { useEffect, useMemo, useState } from 'react';
import { Calendar, Search, Edit, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  correctAttendanceRecord,
  subscribeToAllAttendance,
  subscribeToLiveAttendance,
} from '../services/attendanceService';
import { WORK_TYPE_OPTIONS } from '../config/constants';
import { formatWorkTypeSummary, isMissedCheckout, resolveWorkTypeOption } from '../domain/calculators';
import {
  buildIstDateTime,
  formatDuration,
  formatTime,
  getTodayDateString,
  toIstTimeInputValue,
} from '../utils/dateTimeUtils';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

export default function AttendancePage({ mode = 'live' }) {
  const isHistory = mode === 'history';
  const { adminUser } = useAuth();

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // History filters matching LiveAttendanceFragment.java
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Manual Correction Modal
  const [editingRecord, setEditingRecord] = useState(null);
  const [checkInTimeStr, setCheckInTimeStr] = useState('');
  const [checkOutTimeStr, setCheckOutTimeStr] = useState('');
  const [workTypeKey, setWorkTypeKey] = useState('SAMITI_WORK');
  const [customRate, setCustomRate] = useState('');
  const [projectName, setProjectName] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionError, setCorrectionError] = useState('');
  const [saving, setSaving] = useState(false);

  const todayStr = getTodayDateString();

  useEffect(() => {
    setLoading(true);
    const unsub = isHistory
      ? subscribeToAllAttendance(
          (list) => {
            setRecords(list);
            setLoading(false);
          },
          (err) => {
            setError(err);
            setLoading(false);
          }
        )
      : subscribeToLiveAttendance(
          todayStr,
          (list) => {
            setRecords(list);
            setLoading(false);
          },
          (err) => {
            setError(err);
            setLoading(false);
          }
        );
    return () => unsub();
  }, [isHistory, todayStr]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (isHistory && dateFilter && r.date !== dateFilter) return false;
      const derivedStatus =
        r.status === 'CHECKED_IN' && isMissedCheckout(r) ? 'INCOMPLETE' : r.status;
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'MISSED' && derivedStatus !== 'INCOMPLETE' && r.status !== 'CHECKED_IN') {
          return false;
        } else if (statusFilter !== 'MISSED' && derivedStatus !== statusFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        (r.internName || '').toLowerCase().includes(q) ||
        (r.internId || '').toLowerCase().includes(q)
      );
    });
  }, [records, isHistory, dateFilter, statusFilter, searchQuery]);

  const openCorrectionDialog = (record) => {
    setEditingRecord(record);
    setCheckInTimeStr(toIstTimeInputValue(record.checkInTime) || '09:30');
    setCheckOutTimeStr(toIstTimeInputValue(record.checkOutTime) || '18:00');
    const resolvedWt = resolveWorkTypeOption(record.workType, record.applicableHourlyRate);
    setWorkTypeKey(resolvedWt.key);
    setCustomRate(resolvedWt.customRate && record.applicableHourlyRate ? String(record.applicableHourlyRate) : '');
    setProjectName(record.projectName || '');
    setCorrectionReason(record.correctionReason || '');
    setCorrectionError('');
  };

  const handleSaveCorrection = async (e) => {
    e.preventDefault();
    if (!editingRecord) return;
    setCorrectionError('');

    const anchorDate = editingRecord.date || todayStr;
    const newIn = buildIstDateTime(anchorDate, checkInTimeStr);
    const newOut = buildIstDateTime(anchorDate, checkOutTimeStr);
    const selectedWt = resolveWorkTypeOption(workTypeKey, null);
    let finalRate = selectedWt.hourlyRate;
    if (selectedWt.customRate) {
      finalRate = Number(customRate);
      if (!Number.isFinite(finalRate) || finalRate <= 0 || finalRate > 5000) {
        return setCorrectionError('Please enter a valid custom hourly price between ₹1 and ₹5000.');
      }
    }

    setSaving(true);
    try {
      await correctAttendanceRecord({
        attendanceId: editingRecord.attendanceId,
        newCheckInDate: newIn,
        newCheckOutDate: newOut,
        reason: correctionReason,
        adminUid: adminUser?.uid || 'ADMIN',
        applicableHourlyRate: finalRate,
        workType: selectedWt.key,
        workTypeLabel: selectedWt.shortLabel,
        projectName: selectedWt.externalProject ? projectName : '',
      });
      setEditingRecord(null);
      setToast(`Attendance corrected for ${editingRecord.internName || editingRecord.internId}.`);
    } catch (err) {
      setCorrectionError(err?.message || 'Failed to update attendance record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-[#0F172A]">
          {isHistory ? 'Attendance History Log' : 'Live Attendance'}
        </h2>
        <p className="text-sm text-[#475569]">
          {isHistory
            ? 'Filter past & today’s attendance across all Digital Team students. Edit any record or missed check-out.'
            : `Real-time office check-ins and completed shifts for today (${todayStr} IST).`}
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

      {/* Filter Bar */}
      <div className="rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Student Name or ID..."
            className="w-full rounded-xl border border-[#CBD5E1] pl-9 pr-3 py-2 text-sm"
          />
        </div>

        {isHistory && (
          <div className="flex items-center gap-2">
            <div className="relative">
              <Calendar className="h-4 w-4 text-[#64748B] absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="rounded-xl border border-[#CBD5E1] pl-9 pr-3 py-1.5 text-sm"
              />
            </div>
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs font-semibold text-[#334155] hover:bg-slate-100"
              >
                All Dates
              </button>
            )}
          </div>
        )}

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm"
        >
          <option value="ALL">All Statuses</option>
          <option value="CHECKED_IN">Checked In</option>
          <option value="COMPLETED">Completed</option>
          <option value="INCOMPLETE">Incomplete / Missed Checkout</option>
        </select>

        <span className="text-xs font-semibold text-[#475569] ml-auto">
          {filteredRecords.length} {filteredRecords.length === 1 ? 'record' : 'records'}
        </span>
      </div>

      {/* Records Table */}
      <div className="rounded-2xl border border-[#CBD5E1] bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-[#475569]">Loading attendance records...</div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#475569]">
            {isHistory
              ? 'No attendance records match the selected filter.'
              : `No students have checked in today (${todayStr}) yet.`}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold uppercase text-[#475569]">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Check In</th>
                  <th className="px-4 py-3">Check Out</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Work Type & Rate</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredRecords.map((r) => {
                  const missed = r.status === 'CHECKED_IN' && isMissedCheckout(r);
                  const effectiveStatus = missed ? 'INCOMPLETE' : r.status;
                  return (
                    <tr key={r.attendanceId} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3 font-mono text-xs text-[#334155]">{r.date}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#0F172A]">{r.internName || 'Student'}</div>
                        <div className="text-xs font-mono text-[#475569]">{r.internId}</div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-[#0F172A]">
                        {formatTime(r.checkInTime)}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-[#0F172A]">
                        {r.checkOutTime ? formatTime(r.checkOutTime) : missed ? (
                          <span className="inline-flex items-center gap-1 text-[#B91C1C] font-semibold">
                            <AlertTriangle className="h-3.5 w-3.5" /> Missed
                          </span>
                        ) : '--:--'}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-[#1E3A8A]">
                        {formatDuration(r.totalMinutes)}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#334155]">
                        <div className="font-semibold text-[#1E3A8A]">
                          ₹{Number(r.applicableHourlyRate || 0).toFixed(0)}/hr
                        </div>
                        <div className="text-[11px] text-[#475569]">
                          {formatWorkTypeSummary(r)}
                        </div>
                      </td>
                      <td className="px-4 py-3 space-y-1">
                        <StatusBadge status={effectiveStatus} />
                        {r.isCorrected && (
                          <div className="text-[10px] font-semibold text-[#B45309]">
                            Corrected: {r.correctionReason}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openCorrectionDialog(r)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#DBEAFE] px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-200"
                        >
                          <Edit className="h-3.5 w-3.5" /> Correct
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Manual Attendance Correction Modal (matching DialogManualCorrectionBinding) */}
      <Modal
        open={Boolean(editingRecord)}
        title="Manual Attendance Correction"
        subtitle={
          editingRecord
            ? `${editingRecord.internName || 'Student'} (${editingRecord.internId}) • ${editingRecord.date}`
            : ''
        }
        onClose={() => setEditingRecord(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveCorrection} className="space-y-4">
          {correctionError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-[#B91C1C]">
              {correctionError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Check-In Time (IST) *
              </label>
              <input
                type="time"
                required
                value={checkInTimeStr}
                onChange={(e) => setCheckInTimeStr(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Check-Out Time (IST) *
              </label>
              <input
                type="time"
                required
                value={checkOutTimeStr}
                onChange={(e) => setCheckOutTimeStr(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Work Type &amp; Hourly Rate *
            </label>
            <select
              value={workTypeKey}
              onChange={(e) => setWorkTypeKey(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm"
            >
              {WORK_TYPE_OPTIONS.map((wt) => (
                <option key={wt.key} value={wt.key}>
                  {wt.label}
                </option>
              ))}
            </select>
          </div>

          {resolveWorkTypeOption(workTypeKey, null).customRate && (
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Custom Hourly Price (₹/hr) *
              </label>
              <input
                type="number"
                step="1"
                min="1"
                max="5000"
                required
                value={customRate}
                onChange={(e) => setCustomRate(e.target.value)}
                placeholder="e.g. 120, 150, 200"
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>
          )}

          {resolveWorkTypeOption(workTypeKey, null).externalProject && (
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Outside Samiti Project Name (Optional)
              </label>
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="e.g. Client Workshop / External Survey"
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Mandatory Reason *
            </label>
            <textarea
              rows={3}
              required
              value={correctionReason}
              onChange={(e) => setCorrectionReason(e.target.value)}
              placeholder="e.g. Missed QR scan at office exit; verified by supervisor"
              className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingRecord(null)}
              className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172554]"
            >
              {saving ? 'Saving...' : 'Save Correction'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
