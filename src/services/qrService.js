import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import QRCode from 'qrcode';
import { db } from '../config/firebase';
import { COLLECTIONS, DEFAULTS } from '../config/constants';
import { buildQRPayload, generateSecureToken, sha256Hex } from '../domain/calculators';
import { logAdminAction } from './auditLogger';

export async function createDynamicQRSession(action = 'ENTRY', adminUid = 'ADMIN', workConfig = null) {
  const normalizedAction = action === 'EXIT' ? 'EXIT' : 'ENTRY';
  const rawToken = generateSecureToken();
  const tokenHash = await sha256Hex(rawToken);
  const sessionId = globalThis.crypto.randomUUID();
  const nowSeconds = Math.floor(Date.now() / 1000);
  const expiresAt = new Timestamp(nowSeconds + DEFAULTS.QR_SESSION_VALIDITY_SECONDS, 0);

  const sessionData = {
    sessionId,
    action: normalizedAction,
    tokenHash,
    createdAt: serverTimestamp(),
    expiresAt,
    status: 'ACTIVE',
    createdBy: adminUid || 'ADMIN',
    scannedUserIds: [],
  };

  if (normalizedAction === 'ENTRY') {
    const rate = Number(workConfig?.applicableHourlyRate || 70);
    sessionData.workType = workConfig?.workType || 'SAMITI_WORK';
    sessionData.workTypeLabel = workConfig?.workTypeLabel || 'Samiti Projects';
    sessionData.applicableHourlyRate = rate > 0 ? rate : 70;
    sessionData.projectName = (workConfig?.projectName || '').trim();
  }

  await setDoc(doc(db, COLLECTIONS.QR_SESSIONS, sessionId), sessionData);

  const qrContent = buildQRPayload(sessionId, rawToken, normalizedAction);
  const qrDataUrl = await QRCode.toDataURL(qrContent, {
    width: 480,
    margin: 2,
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });

  return {
    sessionId,
    rawToken,
    action: normalizedAction,
    workType: sessionData.workType || '',
    workTypeLabel: sessionData.workTypeLabel || '',
    applicableHourlyRate: sessionData.applicableHourlyRate || 0,
    projectName: sessionData.projectName || '',
    qrContent,
    qrDataUrl,
    expiresAt,
  };
}

export function subscribeToQRSession(sessionId, onData, onError) {
  if (!db || !sessionId) return () => {};
  return onSnapshot(
    doc(db, COLLECTIONS.QR_SESSIONS, sessionId),
    (snap) => {
      if (snap.exists()) {
        onData({ ...snap.data(), sessionId: snap.id });
      }
    },
    (err) => onError?.(err?.message || 'Failed to listen to QR session.')
  );
}

export function subscribeToRecentQRSessions(onData, onError) {
  if (!db) return () => {};
  return onSnapshot(
    query(collection(db, COLLECTIONS.QR_SESSIONS), orderBy('createdAt', 'desc'), limit(25)),
    (snap) => {
      onData(snap.docs.map((d) => ({ ...d.data(), sessionId: d.id })));
    },
    (err) => onError?.(err?.message || 'Failed to load QR sessions.')
  );
}

export async function markSessionExpiredIfActive(sessionId) {
  if (!db || !sessionId) return;
  try {
    const ref = doc(db, COLLECTIONS.QR_SESSIONS, sessionId);
    const snap = await getDoc(ref);
    if (snap.exists() && String(snap.data().status || '').toUpperCase() === 'ACTIVE') {
      await updateDoc(ref, {
        status: 'EXPIRED',
        expiredAt: serverTimestamp(),
      });
    }
  } catch {
    // Best-effort rotation expiry
  }
}

export async function revokeQRSession(sessionId, adminUid = 'ADMIN') {
  if (!db || !sessionId) throw new Error('Session ID is required.');
  await updateDoc(doc(db, COLLECTIONS.QR_SESSIONS, sessionId), {
    status: 'REVOKED',
    revokedAt: serverTimestamp(),
    revokedBy: adminUid || 'ADMIN',
  });
  await logAdminAction(
    adminUid,
    'QR_SESSION_REVOKED',
    'QR_SESSION',
    sessionId,
    `Admin revoked active QR session ${sessionId}`
  );
}
