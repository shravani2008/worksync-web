import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import { COLLECTIONS, PRIMARY_ADMIN_EMAIL } from '../config/constants';

/**
 * Append-only Admin Activity / Audit logger matching Android AuditLogger.java.
 */
export async function logAdminAction(actorUid, action, targetEntity, targetId, description) {
  if (!db) return;
  try {
    const currentUser = auth?.currentUser;
    const resolvedUid = currentUser?.uid || actorUid || 'ADMIN';
    const resolvedEmail = currentUser?.email || PRIMARY_ADMIN_EMAIL;
    const logId = globalThis.crypto.randomUUID();

    await setDoc(doc(db, COLLECTIONS.AUDIT_LOGS, logId), {
      logId,
      actorUid: resolvedUid,
      actorEmail: resolvedEmail,
      actorRole: 'ADMIN',
      action,
      targetEntity,
      targetId,
      description,
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    // Non-blocking audit logging matching Android behavior
    console.warn('Audit log write skipped:', err?.message || err);
  }
}
