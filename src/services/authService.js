import {
  signInWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  doc,
  setDoc,
  getDocs,
  collection,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, googleProvider, isFirebaseConfigured } from '../config/firebase';
import { COLLECTIONS, isAuthorizedAdminEmail } from '../config/constants';

function ensureConfigured() {
  if (!isFirebaseConfigured || !auth || !db) {
    throw new Error('Firebase Web SDK configuration is missing in .env.local.');
  }
}

export async function verifyAndProvisionAdmin(firebaseUser) {
  if (!firebaseUser) {
    throw new Error('Authentication failed: User profile not found.');
  }
  const email = (firebaseUser.email || '').trim().toLowerCase();
  if (!isAuthorizedAdminEmail(email)) {
    await firebaseSignOut(auth);
    throw new Error(
      `Access Denied: Web Admin Dashboard is strictly restricted to authorized Admin accounts (coo@samiti.org, 08shravanipatil@gmail.com). '${firebaseUser.email || 'Unknown'}' is not authorized.`
    );
  }

  const displayName = (firebaseUser.displayName || '').trim() || 'COO Administrator';
  const photoUrl = firebaseUser.photoURL || '';
  const uid = firebaseUser.uid;

  await setDoc(
    doc(db, COLLECTIONS.USERS, uid),
    {
      uid,
      email,
      displayName,
      photoUrl,
      role: 'ADMIN',
      isActive: true,
      updatedAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
    },
    { merge: true }
  );

  return {
    uid,
    email,
    displayName,
    photoUrl,
    role: 'ADMIN',
    isActive: true,
  };
}

export async function loginWithEmail(email, password) {
  ensureConfigured();
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail) throw new Error('Please enter your email address.');
  if (!password || password.length < 6) throw new Error('Password must be at least 6 characters.');

  const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
  return verifyAndProvisionAdmin(cred.user);
}

export async function loginWithGoogle() {
  ensureConfigured();
  const cred = await signInWithPopup(auth, googleProvider);
  return verifyAndProvisionAdmin(cred.user);
}

export async function sendAdminPasswordReset(email) {
  ensureConfigured();
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail) {
    throw new Error('Enter your email address first to receive a password reset link.');
  }
  await sendPasswordResetEmail(auth, cleanEmail);
  return `Password reset link sent to ${cleanEmail}. Check your inbox or spam folder.`;
}

export async function signOutAdmin() {
  if (!auth) return;
  await firebaseSignOut(auth);
}

/**
 * Mirrors AdminMainActivity.runDatabaseHealthCheck() across all 5 core collections.
 */
export async function runDatabaseHealthCheck() {
  ensureConfigured();
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Firebase Auth session is not active. Please sign in again.');
  }

  const targets = [
    { key: 'interns', label: 'Team Students (interns)' },
    { key: 'attendance', label: 'Attendance (attendance)' },
    { key: 'leave_requests', label: 'Leave Requests (leave_requests)' },
    { key: 'payroll', label: 'Payroll Slips (payroll)' },
    { key: 'holidays', label: 'Holidays (holidays)' },
  ];

  const results = await Promise.all(
    targets.map(async (item) => {
      try {
        const snap = await getDocs(collection(db, item.key));
        return { ...item, ok: true, count: snap.size };
      } catch (err) {
        return { ...item, ok: false, error: err?.message || 'Permission / network error' };
      }
    })
  );

  return {
    projectId: 'worksync-429ab',
    email: currentUser.email,
    uid: currentUser.uid,
    collections: results,
  };
}
