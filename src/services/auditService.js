import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';

export function subscribeToAuditLogs(maxCount = 200, onData, onError) {
  if (!db) return () => {};
  return onSnapshot(
    query(collection(db, COLLECTIONS.AUDIT_LOGS), orderBy('timestamp', 'desc'), limit(maxCount)),
    (snap) => {
      onData(snap.docs.map((d) => ({ ...d.data(), logId: d.data().logId || d.id })));
    },
    (err) => onError?.(err?.message || 'Unable to load activity history.')
  );
}
