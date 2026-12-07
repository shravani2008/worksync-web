import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { QrCode, RefreshCw, ShieldOff, Users, Clock } from 'lucide-react';
import { DEFAULTS } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import {
  createDynamicQRSession,
  markSessionExpiredIfActive,
  revokeQRSession,
  subscribeToQRSession,
  subscribeToRecentQRSessions,
} from '../services/qrService';
import { formatTime } from '../utils/dateTimeUtils';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

export default function QrKioskPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialAction = searchParams.get('action') === 'EXIT' ? 'EXIT' : 'ENTRY';
  const { adminUser } = useAuth();

  const [action, setAction] = useState(initialAction);
  const [sessionPayload, setSessionPayload] = useState(null);
  const [liveSession, setLiveSession] = useState(null);
  const [recentSessions, setRecentSessions] = useState([]);
  const [secondsLeft, setSecondsLeft] = useState(DEFAULTS.QR_SESSION_VALIDITY_SECONDS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revoked, setRevoked] = useState(false);
  const [revokeModalOpen, setRevokeModalOpen] = useState(false);
  const [revokeTargetId, setRevokeTargetId] = useState('');

  const currentSessionIdRef = useRef(null);
  const timerRef = useRef(null);
  const unsubSessionRef = useRef(null);

  const cleanupTimersAndListeners = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (unsubSessionRef.current) {
      unsubSessionRef.current();
      unsubSessionRef.current = null;
    }
  }, []);

  const rotateSession = useCallback(
    async (targetAction) => {
      cleanupTimersAndListeners();
      setLoading(true);
      setError('');
      setRevoked(false);

      const previousId = currentSessionIdRef.current;
      if (previousId) {
        await markSessionExpiredIfActive(previousId);
      }

      try {
        const created = await createDynamicQRSession(targetAction, adminUser?.uid || 'ADMIN');
        currentSessionIdRef.current = created.sessionId;
        setSessionPayload(created);
        setLiveSession({ sessionId: created.sessionId, scannedUserIds: [], status: 'ACTIVE' });
        setSecondsLeft(DEFAULTS.QR_SESSION_VALIDITY_SECONDS);
        setLoading(false);

        unsubSessionRef.current = subscribeToQRSession(created.sessionId, (docData) => {
          setLiveSession(docData);
          if (docData.status === 'REVOKED') {
            setRevoked(true);
            if (timerRef.current) {
              clearInterval(timerRef.current);
              timerRef.current = null;
            }
          }
        });

        let remaining = DEFAULTS.QR_SESSION_VALIDITY_SECONDS;
        timerRef.current = setInterval(() => {
          remaining -= 1;
          setSecondsLeft(Math.max(0, remaining));
          if (remaining <= 0) {
            clearInterval(timerRef.current);
            timerRef.current = null;
            rotateSession(targetAction);
          }
        }, 1000);
      } catch (err) {
        setError(err?.message || 'Failed to create dynamic QR session.');
        setLoading(false);
      }
    },
    [adminUser?.uid, cleanupTimersAndListeners]
  );

  useEffect(() => {
    rotateSession(action);
    return () => {
      cleanupTimersAndListeners();
      if (currentSessionIdRef.current) {
        markSessionExpiredIfActive(currentSessionIdRef.current);
      }
    };
  }, [action, rotateSession, cleanupTimersAndListeners]);

  useEffect(() => {
    const unsub = subscribeToRecentQRSessions(setRecentSessions);
    return () => unsub();
  }, []);

  const handleActionSwitch = (nextAction) => {
    setSearchParams({ action: nextAction });
    setAction(nextAction);
  };

  const handleConfirmRevoke = async () => {
    const idToRevoke = revokeTargetId || sessionPayload?.sessionId;
    if (!idToRevoke) return;
    try {
      await revokeQRSession(idToRevoke, adminUser?.uid || 'ADMIN');
      if (idToRevoke === sessionPayload?.sessionId) {
        cleanupTimersAndListeners();
        setRevoked(true);
      }
      setRevokeModalOpen(false);
    } catch (err) {
      setError(err?.message || 'Failed to revoke session.');
    }
  };

  const scannedList = Array.isArray(liveSession?.scannedUserIds) ? liveSession.scannedUserIds : [];
  const progressPct = Math.round((secondsLeft / DEFAULTS.QR_SESSION_VALIDITY_SECONDS) * 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F172A]">QR Attendance Kiosk</h2>
          <p className="text-sm text-[#475569]">
            45-second cryptographic SHA-256 QR sessions synchronized across Android & Web.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#CBD5E1] bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => handleActionSwitch('ENTRY')}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
              action === 'ENTRY' ? 'bg-[#1E3A8A] text-white' : 'text-[#334155] hover:bg-slate-100'
            }`}
          >
            ENTRY ATTENDANCE
          </button>
          <button
            type="button"
            onClick={() => handleActionSwitch('EXIT')}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
              action === 'EXIT' ? 'bg-[#0F766E] text-white' : 'text-[#334155] hover:bg-slate-100'
            }`}
          >
            EXIT ATTENDANCE
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[#B91C1C]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Kiosk QR Card */}
        <div className="lg:col-span-6 rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xs flex flex-col items-center text-center">
          <span
            className={`rounded-full px-3.5 py-1 text-xs font-bold tracking-wider uppercase ${
              action === 'ENTRY' ? 'bg-[#DBEAFE] text-[#1E3A8A]' : 'bg-[#CCFBF1] text-[#0F766E]'
            }`}
          >
            SESSION: {action} ATTENDANCE
          </span>

          <div className="mt-5 relative flex items-center justify-center rounded-2xl border-2 border-[#E2E8F0] bg-white p-4 w-72 h-72">
            {loading ? (
              <div className="text-sm text-[#475569]">Generating encrypted QR...</div>
            ) : revoked ? (
              <div className="space-y-2 text-[#B91C1C]">
                <ShieldOff className="h-12 w-12 mx-auto" />
                <div className="text-sm font-bold">Session Revoked</div>
                <p className="text-xs text-[#475569]">Click Force Refresh to start a new QR.</p>
              </div>
            ) : (
              sessionPayload?.qrDataUrl && (
                <img
                  src={sessionPayload.qrDataUrl}
                  alt="Attendance QR Code"
                  className="w-full h-full object-contain"
                />
              )
            )}
          </div>

          {/* Countdown Bar */}
          <div className="mt-5 w-full max-w-xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#334155]">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {revoked ? 'Session Revoked' : `Refreshing in ${secondsLeft}s`}
              </span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
              <div
                className={`h-full transition-all duration-700 ${
                  action === 'ENTRY' ? 'bg-[#1E3A8A]' : 'bg-[#0F766E]'
                }`}
                style={{ width: `${revoked ? 0 : progressPct}%` }}
              />
            </div>
          </div>

          <div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] px-4 py-2 text-sm font-semibold text-[#0F172A]">
            <Users className="h-4 w-4 text-[#1E3A8A]" />
            <span>
              {scannedList.length}{' '}
              {scannedList.length === 1 ? 'Intern Scanned' : 'Interns Scanned This Session'}
            </span>
          </div>

          {scannedList.length > 0 && (
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {scannedList.map((id) => (
                <span key={id} className="rounded-md bg-[#DCFCE7] px-2 py-0.5 text-xs font-mono font-semibold text-[#15803D]">
                  {id}
                </span>
              ))}
            </div>
          )}

          <div className="mt-6 flex w-full max-w-xs gap-3">
            <button
              type="button"
              onClick={() => rotateSession(action)}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E3A8A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#172554]"
            >
              <RefreshCw className="h-4 w-4" /> Force Refresh
            </button>
            <button
              type="button"
              disabled={!sessionPayload || revoked}
              onClick={() => {
                setRevokeTargetId(sessionPayload.sessionId);
                setRevokeModalOpen(true);
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#FEE2E2] px-4 py-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-red-200 disabled:opacity-50"
            >
              <ShieldOff className="h-4 w-4" /> Revoke
            </button>
          </div>
        </div>

        {/* Live Session Monitor (Cross-Platform Android & Web QR Sessions) */}
        <div className="lg:col-span-6 rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-[#0F172A]">Recent & Active QR Sessions</h3>
              <p className="text-xs text-[#475569]">
                Shows sessions created on both Android Admin App and Web Kiosk in real time.
              </p>
            </div>
            <QrCode className="h-5 w-5 text-[#1E3A8A]" />
          </div>

          <div className="flex-1 overflow-y-auto max-h-[430px] divide-y divide-[#E2E8F0]">
            {recentSessions.length === 0 ? (
              <p className="text-sm text-[#475569] py-8 text-center">No QR sessions recorded yet.</p>
            ) : (
              recentSessions.map((s) => (
                <div key={s.sessionId} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#0F172A]">{s.action}</span>
                      <StatusBadge status={s.status} />
                      <span className="text-xs text-[#475569]">
                        • {Array.isArray(s.scannedUserIds) ? s.scannedUserIds.length : 0} scans
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-[#64748B] truncate mt-0.5">
                      ID: {s.sessionId} • Created {formatTime(s.createdAt)}
                    </div>
                  </div>
                  {s.status === 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => {
                        setRevokeTargetId(s.sessionId);
                        setRevokeModalOpen(true);
                      }}
                      className="shrink-0 rounded-lg bg-[#FEE2E2] px-2.5 py-1 text-xs font-semibold text-[#B91C1C] hover:bg-red-200"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <Modal open={revokeModalOpen} title="Revoke QR Session" onClose={() => setRevokeModalOpen(false)} maxWidth="max-w-sm">
        <p className="text-sm text-[#334155]">
          Are you sure you want to revoke this attendance QR session? Any student scans after revocation will be rejected.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setRevokeModalOpen(false)} className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold">Cancel</button>
          <button type="button" onClick={handleConfirmRevoke} className="rounded-xl bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white">Revoke</button>
        </div>
      </Modal>
    </div>
  );
}
