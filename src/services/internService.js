import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS, DEFAULT_DEPARTMENTS, DEFAULTS, DOC_GLOBAL_SETTINGS } from '../config/constants';
import { extractDteSequenceNumber, formatEnrollmentId } from '../domain/calculators';
import { toJsDate } from '../utils/dateTimeUtils';
import { logAdminAction } from './auditLogger';

function sortInternsDescending(list) {
  return [...list].sort((a, b) => {
    const da = toJsDate(a.createdAt)?.getTime() || 0;
    const dbTime = toJsDate(b.createdAt)?.getTime() || 0;
    if (da !== dbTime) return dbTime - da;
    return (b.internId || '').localeCompare(a.internId || '');
  });
}

export function subscribeToInterns(onData, onError) {
  if (!db) return () => {};
  return onSnapshot(
    collection(db, COLLECTIONS.INTERNS),
    (snap) => {
      const list = snap.docs.map((d) => ({ ...d.data(), internId: d.id }));
      onData(sortInternsDescending(list));
    },
    (err) => onError?.(err?.message || 'Failed to subscribe to Team Directory.')
  );
}

export function subscribeToInternById(internId, onData, onError) {
  if (!db || !internId) return () => {};
  return onSnapshot(
    doc(db, COLLECTIONS.INTERNS, internId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
      } else {
        onData({ ...snap.data(), internId: snap.id });
      }
    },
    (err) => onError?.(err?.message || 'Failed to read student profile.')
  );
}

export async function getDepartments() {
  const snap = await getDocs(collection(db, COLLECTIONS.DEPARTMENTS));
  if (snap.empty) {
    await Promise.all(
      DEFAULT_DEPARTMENTS.map((dept) =>
        setDoc(doc(db, COLLECTIONS.DEPARTMENTS, dept.departmentId), dept)
      )
    );
    return DEFAULT_DEPARTMENTS;
  }
  return snap.docs.map((d) => ({ ...d.data(), departmentId: d.id }));
}

export async function generateNextEnrollmentId() {
  const settingsRef = doc(db, COLLECTIONS.SETTINGS, DOC_GLOBAL_SETTINGS);
  try {
    const internSnap = await getDocs(collection(db, COLLECTIONS.INTERNS));
    let maxExistingSeq = 0;
    for (const d of internSnap.docs) {
      const seq = extractDteSequenceNumber(d.id);
      if (seq > maxExistingSeq) maxExistingSeq = seq;
    }
    if (maxExistingSeq === 0) {
      await setDoc(settingsRef, { currentEnrollmentSequence: 0 }, { merge: true }).catch(() => {});
    }
    return formatEnrollmentId(maxExistingSeq + 1);
  } catch {
    return formatEnrollmentId(1);
  }
}

export async function saveIntern(internData, isNew, adminUid) {
  const primary = (internData.email || '').trim().toLowerCase();
  const secondary = (internData.secondaryEmail || '').trim().toLowerCase();
  const docId = (internData.internId || '').trim();

  if (!docId) throw new Error('Enrollment ID cannot be empty.');
  if (!primary) throw new Error('Valid primary email address is required.');
  if (secondary && secondary === primary) {
    throw new Error('Alternate email must be different from primary email.');
  }

  // Check duplicates across primary & optional secondary email
  const allSnap = await getDocs(collection(db, COLLECTIONS.INTERNS));
  for (const existingDoc of allSnap.docs) {
    if (!isNew && existingDoc.id === docId) continue;
    const d = existingDoc.data();
    const exPrimary = (d.email || '').trim().toLowerCase();
    const exSecondary = (d.secondaryEmail || '').trim().toLowerCase();
    if (primary && (primary === exPrimary || primary === exSecondary)) {
      throw new Error(`Email '${primary}' is already assigned to another student (${existingDoc.id}).`);
    }
    if (secondary && (secondary === exPrimary || secondary === exSecondary)) {
      throw new Error(`Alternate email '${secondary}' is already assigned to another student (${existingDoc.id}).`);
    }
  }

  const internRef = doc(db, COLLECTIONS.INTERNS, docId);
  if (isNew) {
    const existingIdDoc = await getDoc(internRef);
    if (existingIdDoc.exists()) {
      throw new Error(`Enrollment ID '${docId}' already exists. Generate a fresh ID.`);
    }
  }

  const payload = {
    ...internData,
    internId: docId,
    email: primary,
    secondaryEmail: secondary,
    hourlyRate: Number(internData.hourlyRate) || DEFAULTS.HOURLY_RATE,
    paidLeaveBalance: typeof internData.paidLeaveBalance === 'number' ? internData.paidLeaveBalance : 0,
    emergencyLeaveBalance: typeof internData.emergencyLeaveBalance === 'number'
      ? internData.emergencyLeaveBalance
      : DEFAULTS.DEFAULT_EMERGENCY_LEAVES_PER_MONTH,
    updatedAt: Timestamp.now(),
  };

  if (isNew) {
    payload.createdBy = adminUid || 'ADMIN';
    payload.createdAt = Timestamp.now();
  }

  await setDoc(internRef, payload, { merge: true });

  if (isNew) {
    const savedSeq = extractDteSequenceNumber(docId);
    if (savedSeq > 0) {
      await setDoc(
        doc(db, COLLECTIONS.SETTINGS, DOC_GLOBAL_SETTINGS),
        { currentEnrollmentSequence: savedSeq },
        { merge: true }
      ).catch(() => {});
    }
  }

  if (!isNew && payload.uid) {
    try {
      await updateDoc(doc(db, COLLECTIONS.USERS, String(payload.uid).trim()), {
        isActive: String(payload.status).toUpperCase() === 'ACTIVE',
        displayName: payload.fullName || 'Intern',
        departmentId: payload.departmentId || 'General',
        updatedAt: serverTimestamp(),
      });
    } catch {
      // User doc may not be linked yet
    }
  }

  await logAdminAction(
    adminUid,
    isNew ? 'INTERN_ENROLLED' : 'INTERN_UPDATED',
    'INTERN',
    docId,
    `${isNew ? 'Enrolled new intern' : 'Updated intern'} ${payload.fullName} (${docId})`
  );

  return payload;
}

export async function updateInternStatus(internId, newStatus, adminUid, reason) {
  const internRef = doc(db, COLLECTIONS.INTERNS, internId);
  const snap = await getDoc(internRef);
  if (!snap.exists()) throw new Error('Intern not found.');

  const linkedUid = snap.data().uid || snap.data().authUid;
  await updateDoc(internRef, {
    status: newStatus,
    updatedAt: serverTimestamp(),
  });

  if (linkedUid && String(linkedUid).trim()) {
    try {
      await updateDoc(doc(db, COLLECTIONS.USERS, String(linkedUid).trim()), {
        isActive: newStatus === 'ACTIVE',
      });
    } catch {
      // Non-fatal if user doc was removed
    }
  }

  await logAdminAction(
    adminUid,
    'INTERN_STATUS_CHANGED',
    'INTERN',
    internId,
    `Changed intern ${internId} status to ${newStatus}. Reason: ${reason || 'Administrative decision'}`
  );
}

export async function updateInternHourlyRate(internId, newRate, adminUid, reason) {
  const rate = Number(newRate);
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error('Hourly rate must be greater than zero.');
  }
  if (!reason || !reason.trim()) {
    throw new Error('Mandatory reason is required for updating hourly rate.');
  }

  await updateDoc(doc(db, COLLECTIONS.INTERNS, internId), {
    hourlyRate: rate,
    lastRateUpdateReason: reason.trim(),
    lastRateUpdatedBy: adminUid || 'ADMIN',
    updatedAt: serverTimestamp(),
  });

  await logAdminAction(
    adminUid,
    'HOURLY_RATE_UPDATED',
    'INTERN',
    internId,
    `Updated hourly rate to ₹${rate}/hr. Reason: ${reason.trim()}`
  );
}

export async function deleteInternAndRevokeAccess(internId, adminUid) {
  const internRef = doc(db, COLLECTIONS.INTERNS, internId);
  const snap = await getDoc(internRef);
  if (!snap.exists()) throw new Error('Intern record not found.');

  const data = snap.data();
  const fullName = data.fullName || internId;
  const linkedUid = (data.uid || data.authUid || '').trim();

  await deleteDoc(internRef);

  const revokePayload = {
    isActive: false,
    internId: '',
    role: 'REVOKED',
    deletedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (linkedUid) {
    try {
      await updateDoc(doc(db, COLLECTIONS.USERS, linkedUid), revokePayload);
    } catch {
      // Ignore if doc absent
    }
  }

  const usersSnap = await getDocs(
    query(collection(db, COLLECTIONS.USERS), where('internId', '==', internId))
  );
  await Promise.all(
    usersSnap.docs.map((uDoc) => updateDoc(uDoc.ref, revokePayload).catch(() => null))
  );

  await logAdminAction(
    adminUid,
    'INTERN_DELETED',
    'INTERN',
    internId,
    `Removed intern ${fullName} (${internId}) from Team Directory and denied app access.`
  );
}
