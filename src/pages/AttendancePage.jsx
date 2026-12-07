import { useEffect, useMemo, useState } from 'react';
import { Calendar, Search, Edit, AlertTriangle, X } from 'lucide-react';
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

  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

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
        <h1 className="font-display text-2xl font-semibold text-ink">
          {isHistory ? 'Attendance history log' : 'Live attendance'}
        </h1>
        <p className="text-sm text-muted mt-1">
          {isHistory
            ? 'Filter past and today’s attendance across Digital Team students. Edit any record or missed check-out.'
            : `Real-time office check-ins and completed shifts for today (${todayStr} IST).`}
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

      {/* Filter Bar */}
      <div className="ws-surface p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search attendance records"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by student name or ID..."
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

        {isHistory && (
          <div className="flex items-center gap-2">
            <div className="relative">
              <Calendar
                className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="date"
                aria-label="Filter by date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="ws-input pl-9 pr-3 w-auto"
              />
            </div>
            {dateFilter && (
              <button type="button" onClick={() => setDateFilter('')} className="ws-key">
                All dates
              </button>
            )}
          </div>
        )}

        <select
          aria-label="Filter by attendance status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="ws-input w-auto"
        >
          <option value="ALL">All statuses</option>
          <option value="CHECKED_IN">Checked in</option>
          <option value="COMPLETED">Completed</option>
          <option value="INCOMPLETE">Incomplete / Missed checkout</option>
        </select>

        <span className="ws-mono-num text-xs font-medium text-muted ml-auto">
          {filteredRecords.length} {filteredRecords.length === 1 ? 'record' : 'records'}
        </span>
      </div>

      {/* Records Table */}
      <div className="ws-surface overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-muted">Loading attendance records…</div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted">
            {isHistory
              ? 'No attendance records match the selected filter.'
              : `No students have checked in today (${todayStr}) yet.`}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm ws-table">
              <thead>
                <tr className="bg-paper-2">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Check-in</th>
                  <th className="px-4 py-3">Check-out</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Work type and rate</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((r) => {
                  const missed = r.status === 'CHECKED_IN' && isMissedCheckout(r);
                  const effectiveStatus = missed ? 'INCOMPLETE' : r.status;
                  return (
                    <tr key={r.attendanceId} className="hover:bg-paper-2">
                      <td className="px-4 py-3 ws-mono-num text-xs text-ink-2 whitespace-nowrap">
                        {r.date}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-ink">{r.internName || 'Student'}</div>
                        <div className="text-xs ws-mono-num text-muted">{r.internId}</div>
                      </td>
                      <td className="px-4 py-3 ws-mono-num text-xs text-ink whitespace-nowrap">
                        {formatTime(r.checkInTime)}
                      </td>
                      <td className="px-4 py-3 ws-mono-num text-xs text-ink whitespace-nowrap">
                        {r.checkOutTime ? formatTime(r.checkOutTime) : missed ? (
                          <span className="inline-flex items-center gap-1 text-error font-medium">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Missed</span>
                          </span>
                        ) : '--:--'}
                      </td>
                      <td className="px-4 py-3 ws-mono-num text-xs font-medium text-accent whitespace-nowrap">
                        {formatDuration(r.totalMinutes)}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-2">
                        <div className="ws-mono-num font-medium text-ink">
                          ₹{Number(r.applicableHourlyRate || 0).toFixed(0)}/hr
                        </div>
                        <div className="text-muted">{formatWorkTypeSummary(r)}</div>
                      </td>
                      <td className="px-4 py-3 space-y-1">
                        <StatusBadge status={effectiveStatus} />
                        {r.isCorrected && (
                          <div className="text-xs text-muted">
                            Corrected: {r.correctionReason}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openCorrectionDialog(r)}
                          className="ws-key min-h-[30px] px-2.5 text-xs"
                        >
                          <Edit className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Correct</span>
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

      {/* Manual Attendance Correction Modal */}
      <Modal
        open={Boolean(editingRecord)}
        title="Manual attendance correction"
        subtitle={
          editingRecord
            ? `${editingRecord.internName || 'Student'} (${editingRecord.internId}), ${editingRecord.date}`
            : ''
        }
        onClose={() => setEditingRecord(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveCorrection} className="space-y-4">
          {correctionError && (
            <div role="alert" className="rounded-input border border-error p-3 text-xs text-error">
              {correctionError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="att-in" className="block text-xs font-medium text-ink-2 mb-1">
                Check-in time (IST)
              </label>
              <input
                id="att-in"
                type="time"
                required
                value={checkInTimeStr}
                onChange={(e) => setCheckInTimeStr(e.target.value)}
                className="ws-input"
              />
            </div>
            <div>
              <label htmlFor="att-out" className="block text-xs font-medium text-ink-2 mb-1">
                Check-out time (IST)
              </label>
              <input
                id="att-out"
                type="time"
                required
                value={checkOutTimeStr}
                onChange={(e) => setCheckOutTimeStr(e.target.value)}
                className="ws-input"
              />
            </div>
          </div>

          <div>
            <label htmlFor="att-wt" className="block text-xs font-medium text-ink-2 mb-1">
              Work type and hourly rate
            </label>
            <select
              id="att-wt"
              value={workTypeKey}
              onChange={(e) => setWorkTypeKey(e.target.value)}
              className="ws-input"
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
              <label htmlFor="att-custom-rate" className="block text-xs font-medium text-ink-2 mb-1">
                Custom hourly price (₹/hr) *
              </label>
              <input
                id="att-custom-rate"
                type="number"
                step="1"
                min="1"
                max="5000"
                required
                value={customRate}
                onChange={(e) => setCustomRate(e.target.value)}
                placeholder="e.g. 120, 150, 200"
                className="ws-input ws-mono-num"
              />
            </div>
          )}

          {resolveWorkTypeOption(workTypeKey, null).externalProject && (
            <div>
              <label htmlFor="att-proj" className="block text-xs font-medium text-ink-2 mb-1">
                Outside Samiti project name (optional)
              </label>
              <input
                id="att-proj"
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="e.g. Client workshop or external survey"
                className="ws-input"
              />
            </div>
          )}

          <div>
            <label htmlFor="att-reason" className="block text-xs font-medium text-ink-2 mb-1">
              Mandatory reason
            </label>
            <textarea
              id="att-reason"
              rows={3}
              required
              value={correctionReason}
              onChange={(e) => setCorrectionReason(e.target.value)}
              placeholder="e.g. Missed QR scan at office exit; verified by supervisor"
              className="ws-input"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingRecord(null)} className="ws-key">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="ws-key ws-key-primary">
              {saving ? 'Saving...' : 'Save correction'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
