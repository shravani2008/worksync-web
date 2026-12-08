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

const ENTRY_WORK_CHOICES = [
  { id: 'NON_PROJECT', title: 'Non project', workType: 'NO_WORK_TODAY', workTypeLabel: 'Non Project', rate: 50 },
  { id: 'SAMITI', title: 'Samiti projects', workType: 'SAMITI_WORK', workTypeLabel: 'Samiti Projects', rate: 70 },
  { id: 'OTHER', title: 'Other project', workType: 'OUTSIDE_SAMITI_CUSTOM', workTypeLabel: 'Other Project', rate: 0 },
];

export default function QrKioskPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialAction = searchParams.get('action') === 'EXIT' ? 'EXIT' : 'ENTRY';
  const { adminUser } = useAuth();

  const [action, setAction] = useState(initialAction);
  const [selectedChoice, setSelectedChoice] = useState('SAMITI');
  const [customRate, setCustomRate] = useState('');
  const [customProjectName, setCustomProjectName] = useState('');
  const [activeWorkConfig, setActiveWorkConfig] = useState({
    workType: 'SAMITI_WORK',
    workTypeLabel: 'Samiti Projects',
    applicableHourlyRate: 70,
    projectName: '',
  });
  const [awaitingCustomGenerate, setAwaitingCustomGenerate] = useState(false);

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
    async (targetAction, workCfg = activeWorkConfig) => {
      cleanupTimersAndListeners();
      setLoading(true);
      setError('');
      setRevoked(false);
      setAwaitingCustomGenerate(false);

      const previousId = currentSessionIdRef.current;
      if (previousId) {
        await markSessionExpiredIfActive(previousId);
      }

      try {
        const created = await createDynamicQRSession(
          targetAction,
          adminUser?.uid || 'ADMIN',
          targetAction === 'ENTRY' ? workCfg : null
        );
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
            rotateSession(targetAction, workCfg);
          }
        }, 1000);
      } catch (err) {
        setError(err?.message || 'Failed to create dynamic QR session.');
        setLoading(false);
      }
    },
    [adminUser?.uid, cleanupTimersAndListeners, activeWorkConfig]
  );

  useEffect(() => {
    if (action === 'ENTRY' && awaitingCustomGenerate) return undefined;
    rotateSession(action, activeWorkConfig);
    return () => {
      cleanupTimersAndListeners();
      if (currentSessionIdRef.current) {
        markSessionExpiredIfActive(currentSessionIdRef.current);
      }
    };
  }, [action, activeWorkConfig, awaitingCustomGenerate, rotateSession, cleanupTimersAndListeners]);

  useEffect(() => {
    const unsub = subscribeToRecentQRSessions(setRecentSessions);
    return () => unsub();
  }, []);

  const handleActionSwitch = (nextAction) => {
    setSearchParams({ action: nextAction });
    setAction(nextAction);
    if (nextAction === 'EXIT') {
      setAwaitingCustomGenerate(false);
    }
  };

  const handleSelectWorkChoice = (choice) => {
    setSelectedChoice(choice.id);
    setError('');
    if (choice.id === 'OTHER') {
      cleanupTimersAndListeners();
      if (currentSessionIdRef.current) {
        markSessionExpiredIfActive(currentSessionIdRef.current);
        currentSessionIdRef.current = null;
      }
      setSessionPayload(null);
      setLoading(false);
      setAwaitingCustomGenerate(true);
      return;
    }
    setAwaitingCustomGenerate(false);
    setActiveWorkConfig({
      workType: choice.workType,
      workTypeLabel: choice.workTypeLabel,
      applicableHourlyRate: choice.rate,
      projectName: '',
    });
  };

  const handleGenerateCustomQr = (e) => {
    e.preventDefault();
    setError('');
    const numRate = Number(customRate);
    if (!customRate || Number.isNaN(numRate) || numRate <= 0 || numRate > 5000) {
      setError('Enter a valid hourly rate between ₹1 and ₹5000/hr for Other project.');
      return;
    }
    setAwaitingCustomGenerate(false);
    setActiveWorkConfig({
      workType: 'OUTSIDE_SAMITI_CUSTOM',
      workTypeLabel: 'Other Project',
      applicableHourlyRate: numRate,
      projectName: customProjectName.trim(),
    });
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">QR attendance kiosk</h1>
          <p className="text-sm text-muted mt-1">
            45-second cryptographic SHA-256 QR sessions synchronized across Android and Web.
          </p>
        </div>

        <div className="inline-flex rounded-input border border-rule bg-paper-2 p-0.5" role="group" aria-label="QR session action">
          <button
            type="button"
            onClick={() => handleActionSwitch('ENTRY')}
            className={`rounded-input px-4 py-1.5 text-xs font-medium transition-colors duration-150 ${
              action === 'ENTRY' ? 'bg-accent text-accent-ink' : 'text-ink-2 hover:text-ink'
            }`}
          >
            Entry attendance
          </button>
          <button
            type="button"
            onClick={() => handleActionSwitch('EXIT')}
            className={`rounded-input px-4 py-1.5 text-xs font-medium transition-colors duration-150 ${
              action === 'EXIT' ? 'bg-accent text-accent-ink' : 'text-ink-2 hover:text-ink'
            }`}
          >
            Exit attendance
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="ws-surface border-error p-4 text-sm text-error">
          {error}
        </div>
      )}

      {/* Admin Entry QR Project Category & Rate Lock */}
      {action === 'ENTRY' && (
        <section className="ws-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-ink">
                1. Choose project category and hourly rate for this Entry QR
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Students scanning this QR automatically receive the selected rate in their daily pay &amp; monthly payroll.
              </p>
            </div>
            {!awaitingCustomGenerate && (
              <span className="ws-mono-num rounded-input border border-rule bg-accent-wash px-3 py-1 text-xs font-medium text-accent">
                Locked: {activeWorkConfig.workTypeLabel} (₹{activeWorkConfig.applicableHourlyRate}/hr)
                {activeWorkConfig.projectName ? ` • ${activeWorkConfig.projectName}` : ''}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {ENTRY_WORK_CHOICES.map((choice) => {
              const active = selectedChoice === choice.id;
              return (
                <button
                  key={choice.id}
                  type="button"
                  onClick={() => handleSelectWorkChoice(choice)}
                  className={`ws-key min-h-[48px] justify-between px-4 ${
                    active ? 'ws-key-primary' : ''
                  }`}
                >
                  <span>{choice.title}</span>
                  <span className="ws-mono-num text-xs opacity-90">
                    {choice.rate > 0 ? `₹${choice.rate}/hr` : 'Custom ₹/hr'}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedChoice === 'OTHER' && (
            <form onSubmit={handleGenerateCustomQr} className="ws-well p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-4">
                <label htmlFor="qr-custom-rate" className="block text-xs font-medium text-ink-2 mb-1">
                  Hourly rate (₹/hr) *
                </label>
                <input
                  id="qr-custom-rate"
                  type="number"
                  min="1"
                  max="5000"
                  step="1"
                  required
                  value={customRate}
                  onChange={(e) => setCustomRate(e.target.value)}
                  placeholder="e.g. 100, 120, 150"
                  className="ws-input"
                />
              </div>
              <div className="sm:col-span-5">
                <label htmlFor="qr-project-name" className="block text-xs font-medium text-ink-2 mb-1">
                  Project name (optional)
                </label>
                <input
                  id="qr-project-name"
                  type="text"
                  value={customProjectName}
                  onChange={(e) => setCustomProjectName(e.target.value)}
                  placeholder="e.g. Annual Tech Fest"
                  className="ws-input"
                />
              </div>
              <div className="sm:col-span-3">
                <button type="submit" className="ws-key ws-key-primary w-full min-h-[38px]">
                  Generate QR
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Kiosk QR Card */}
        <section className="lg:col-span-6 ws-surface p-6 flex flex-col items-center text-center">
          <span className="rounded-input border border-rule bg-accent-wash px-3.5 py-1 text-xs font-medium text-accent">
            {action === 'ENTRY'
              ? awaitingCustomGenerate
                ? 'Select Other project rate above to generate QR'
                : `Entry QR • ${activeWorkConfig.workTypeLabel} (₹${activeWorkConfig.applicableHourlyRate}/hr)`
              : 'Session: Exit attendance'}
          </span>

          <div className="mt-5 relative flex items-center justify-center rounded-card border border-rule-2 bg-key-face p-4 w-72 h-72">
            {awaitingCustomGenerate && action === 'ENTRY' ? (
              <div className="space-y-2 px-4 text-center">
                <QrCode className="h-10 w-10 mx-auto text-accent" aria-hidden="true" />
                <div className="text-sm font-medium text-ink">Enter custom hourly rate</div>
                <p className="text-xs text-muted">
                  Type the hourly rate above and click Generate QR to lock it onto this kiosk session.
                </p>
              </div>
            ) : loading ? (
              <div className="text-sm text-muted">Generating encrypted QR…</div>
            ) : revoked ? (
              <div className="space-y-2 text-error">
                <ShieldOff className="h-12 w-12 mx-auto" aria-hidden="true" />
                <div className="text-sm font-medium">Session revoked</div>
                <p className="text-xs text-muted">Click Force refresh to start a new QR.</p>
              </div>
            ) : (
              sessionPayload?.qrDataUrl && (
                <img
                  src={sessionPayload.qrDataUrl}
                  alt="Attendance QR Code"
                  width={480}
                  height={480}
                  className="w-full h-full object-contain"
                />
              )
            )}
          </div>

          {/* Countdown Bar */}
          <div className="mt-5 w-full max-w-xs space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-ink-2">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>{revoked ? 'Session revoked' : `Refreshing in ${secondsLeft}s`}</span>
              </span>
              <span className="ws-mono-num">{progressPct}%</span>
            </div>
            <div className="h-2.5 w-full rounded-pill bg-paper-3 overflow-hidden">
              <div
                className="h-full bg-accent transition-transform duration-500 origin-left"
                style={{ transform: `scaleX(${revoked ? 0 : progressPct / 100})` }}
              />
            </div>
          </div>

          <div className="mt-4 inline-flex items-center gap-2 rounded-input border border-rule bg-paper-2 px-4 py-2 text-sm font-medium text-ink">
            <Users className="h-4 w-4 text-accent" aria-hidden="true" />
            <span className="ws-mono-num">
              {scannedList.length}{' '}
              {scannedList.length === 1 ? 'intern scanned' : 'interns scanned this session'}
            </span>
          </div>

          {scannedList.length > 0 && (
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {scannedList.map((id) => (
                <span
                  key={id}
                  className="ws-mono-num rounded-input border border-rule bg-paper-2 px-2 py-0.5 text-xs font-medium text-success"
                >
                  {id}
                </span>
              ))}
            </div>
          )}

          <div className="mt-6 flex w-full max-w-xs gap-3">
            <button
              type="button"
              disabled={awaitingCustomGenerate && action === 'ENTRY'}
              onClick={() => rotateSession(action, activeWorkConfig)}
              className="ws-key ws-key-primary flex-1"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Force refresh</span>
            </button>
            <button
              type="button"
              disabled={!sessionPayload || revoked}
              onClick={() => {
                setRevokeTargetId(sessionPayload.sessionId);
                setRevokeModalOpen(true);
              }}
              className="ws-key ws-key-danger flex-1"
            >
              <ShieldOff className="h-4 w-4" aria-hidden="true" />
              <span>Revoke</span>
            </button>
          </div>
        </section>

        {/* Live Session Monitor */}
        <section className="lg:col-span-6 ws-surface overflow-hidden flex flex-col">
          <div className="flex items-center justify-between border-b border-rule px-5 py-3.5 bg-paper-2">
            <div>
              <h2 className="font-display text-base font-semibold text-ink">Recent and active QR sessions</h2>
              <p className="text-xs text-muted mt-0.5">
                Sessions created on Android Admin App and Web Kiosk in real time.
              </p>
            </div>
            <QrCode className="h-5 w-5 text-accent shrink-0" aria-hidden="true" />
          </div>

          <div className="flex-1 overflow-y-auto max-h-[430px] divide-y divide-rule px-5">
            {recentSessions.length === 0 ? (
              <p className="text-sm text-muted py-8 text-center">No QR sessions recorded yet.</p>
            ) : (
              recentSessions.map((s) => (
                <div key={s.sessionId} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-ink">{s.action}</span>
                      {s.applicableHourlyRate > 0 && (
                        <span className="ws-mono-num rounded-input border border-rule bg-accent-wash px-1.5 py-0.5 text-[11px] font-medium text-accent">
                          {s.workTypeLabel || 'Work'} (₹{s.applicableHourlyRate}/hr)
                        </span>
                      )}
                      <StatusBadge status={s.status} />
                      <span className="text-xs ws-mono-num text-muted">
                        {Array.isArray(s.scannedUserIds) ? s.scannedUserIds.length : 0} scans
                      </span>
                    </div>
                    <div className="text-xs ws-mono-num text-muted truncate mt-1">
                      ID: {s.sessionId}, Created {formatTime(s.createdAt)}
                    </div>
                  </div>
                  {s.status === 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => {
                        setRevokeTargetId(s.sessionId);
                        setRevokeModalOpen(true);
                      }}
                      className="ws-key ws-key-danger min-h-[30px] px-2.5 text-xs shrink-0"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <Modal
        open={revokeModalOpen}
        title="Revoke QR session"
        onClose={() => setRevokeModalOpen(false)}
        maxWidth="max-w-sm"
      >
        <p className="text-sm text-ink-2">
          Are you sure you want to revoke this attendance QR session? Any student scans after revocation will be rejected.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setRevokeModalOpen(false)} className="ws-key">
            Cancel
          </button>
          <button type="button" onClick={handleConfirmRevoke} className="ws-key ws-key-danger">
            Revoke
          </button>
        </div>
      </Modal>
    </div>
  );
}
