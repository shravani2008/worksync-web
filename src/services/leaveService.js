import {
  collection,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { toJsDate } from '../utils/dateTimeUtils';
import { logAdminAction } from './auditLogger';

export function subscribeToAdminLeaves(onData, onError) {
  if (!db) return () => {};
  return onSnapshot(
    collection(db, COLLECTIONS.LEAVE_REQUESTS),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...d.data(), requestId: d.id }))
        .sort((a, b) => {
          const tA = toJsDate(a.createdAt)?.getTime() || 0;
          const tB = toJsDate(b.createdAt)?.getTime() || 0;
          return tB - tA;
        });
      onData(list);
    },
    (err) => onError?.(err?.message || 'Failed to sync leave requests.')
  );
}

export async function reviewLeaveRequest(requestId, newStatus, remarks, adminUid = 'ADMIN') {
  if (newStatus === 'REJECTED' && (!remarks || !remarks.trim())) {
    throw new Error('Rejection reason is mandatory.');
  }

  const leaveRef = doc(db, COLLECTIONS.LEAVE_REQUESTS, requestId);

  await runTransaction(db, async (tx) => {
    const leaveSnap = await tx.get(leaveRef);
    if (!leaveSnap.exists()) {
      throw new Error('Leave request not found.');
    }
    const req = leaveSnap.data();
    const currentStatus = String(req.status || '').toUpperCase();
    if (currentStatus !== 'PENDING') {
      throw new Error(`This leave request has already been reviewed (${currentStatus}).`);
    }

    if (newStatus === 'APPROVED' && req.internId) {
      const leaveType = String(req.leaveType || 'UNPAID').toUpperCase();
      // Only EMERGENCY deducts emergencyLeaveBalance; Paid Leave does not exist in WorkSync
      if (leaveType === 'EMERGENCY') {
        const internRef = doc(db, COLLECTIONS.INTERNS, req.internId);
        const internSnap = await tx.get(internRef);
        if (internSnap.exists()) {
          const curBal = Number(internSnap.data().emergencyLeaveBalance ?? 0);
          const days = Number(req.totalDays ?? 1);
          if (curBal < days) {
            throw new Error(
              `Cannot approve: student only has ${curBal} emergency leave day(s) remaining.`
            );
          }
          tx.update(internRef, { emergencyLeaveBalance: curBal - days });
        }
      }
    }

    tx.update(leaveRef, {
      status: newStatus,
      adminRemarks: (remarks || '').trim(),
      reviewedBy: adminUid || 'ADMIN',
      reviewedAt: serverTimestamp(),
    });
  });

  await logAdminAction(
    adminUid,
    newStatus === 'APPROVED' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
    'LEAVE',
    requestId,
    `${newStatus} leave request. Remarks: ${remarks && remarks.trim() ? remarks.trim() : 'None'}`
  );
}
