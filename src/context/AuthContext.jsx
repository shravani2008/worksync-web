import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, isFirebaseConfigured, missingFirebaseKeys } from '../config/firebase';
import { isAuthorizedAdminEmail } from '../config/constants';
import {
  loginWithEmail,
  loginWithGoogle,
  sendAdminPasswordReset,
  signOutAdmin,
  verifyAndProvisionAdmin,
} from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [adminUser, setAdminUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setAdminUser(null);
        setLoading(false);
        return;
      }

      if (!isAuthorizedAdminEmail(fbUser.email)) {
        try {
          await signOutAdmin();
        } catch {
          // Ignore
        }
        setAuthError(
          `Access Denied: '${fbUser.email || 'Unknown'}' is not an authorized Admin account.`
        );
        setAdminUser(null);
        setLoading(false);
        return;
      }

      try {
        const provisioned = await verifyAndProvisionAdmin(fbUser);
        setAdminUser(provisioned);
        setAuthError('');
      } catch (err) {
        setAuthError(err?.message || 'Admin verification failed.');
        setAdminUser(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, []);

  const value = {
    adminUser,
    loading,
    authError,
    setAuthError,
    isFirebaseConfigured,
    missingFirebaseKeys,
    signInEmail: async (email, password) => {
      setAuthError('');
      const u = await loginWithEmail(email, password);
      setAdminUser(u);
      return u;
    },
    signInGoogle: async () => {
      setAuthError('');
      const u = await loginWithGoogle();
      setAdminUser(u);
      return u;
    },
    resetPassword: (email) => sendAdminPasswordReset(email),
    signOut: async () => {
      await signOutAdmin();
      setAdminUser(null);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
