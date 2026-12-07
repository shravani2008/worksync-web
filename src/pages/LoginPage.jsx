import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Lock, Mail, AlertTriangle, CheckCircle2, KeyRound, Eye, EyeOff, AlertCircle, Sun, Moon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useThemePreference } from '../utils/themeUtils';
import BrandWordmark from '../components/BrandWordmark';
import Modal from '../components/Modal';

export default function LoginPage() {
  const {
    adminUser,
    loading,
    authError,
    isFirebaseConfigured,
    missingFirebaseKeys,
    signInEmail,
    signInGoogle,
    resetPassword,
  } = useAuth();
  const { theme, toggleTheme } = useThemePreference();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetStatus, setResetStatus] = useState({ type: '', message: '' });

  if (!loading && adminUser) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    setLocalError('');
    setSubmitting(true);
    try {
      await signInEmail(email, password);
    } catch (err) {
      setLocalError(err?.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLocalError('');
    setSubmitting(true);
    try {
      await signInGoogle();
    } catch (err) {
      setLocalError(err?.message || 'Google Sign-In failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setResetStatus({ type: '', message: '' });
    try {
      const msg = await resetPassword(resetEmail || email);
      setResetStatus({ type: 'success', message: msg });
    } catch (err) {
      setResetStatus({ type: 'error', message: err?.message || 'Unable to send reset email.' });
    }
  };

  const errorBanner = localError || authError;

  return (
    <div className="min-h-screen w-full flex flex-col justify-center bg-paper-2 px-4 py-8 relative">
      <div className="fixed top-4 right-4 z-10">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="ws-key px-3"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4 text-accent" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4 text-accent" aria-hidden="true" />
          )}
          <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>
      </div>
      <div className="mx-auto w-full max-w-md ws-cut shadow-card overflow-hidden">
        <div className="ws-graphite px-6 py-6 border-b border-graphite-2">
          <BrandWordmark variant="login" />
        </div>

        <div className="p-6 space-y-5 bg-key-face">
          {!isFirebaseConfigured && (
            <div className="ws-well border border-rule-2 p-4 text-xs text-ink-2 space-y-1.5">
              <div className="flex items-center gap-2 font-medium text-ink">
                <AlertTriangle className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
                <span>Firebase Web SDK configuration required</span>
              </div>
              <p>
                Copy <code className="ws-mono-num bg-paper-3 px-1 rounded">.env.local.example</code> to{' '}
                <code className="ws-mono-num bg-paper-3 px-1 rounded">.env.local</code> and add your{' '}
                <code className="ws-mono-num bg-paper-3 px-1 rounded">worksync-429ab</code> keys (
                {missingFirebaseKeys.join(', ')}).
              </p>
            </div>
          )}

          {errorBanner && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-input border border-error bg-key-face px-3.5 py-2.5 text-xs text-error"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorBanner}</span>
            </div>
          )}

          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-ink-2 mb-1.5">
                Authorized admin email
              </label>
              <div className="relative">
                <Mail
                  className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="coo@samiti.org"
                  className="ws-input pl-9 pr-3"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="text-xs font-medium text-ink-2">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(email);
                    setResetStatus({ type: '', message: '' });
                    setResetOpen(true);
                  }}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock
                  className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="ws-input pl-9 pr-10"
                />
                <button
                  type="button"
                  aria-label="Hold to reveal password"
                  aria-pressed={showPassword}
                  title="Hold to reveal password"
                  onPointerDown={(e) => {
                    if (e.pointerType === 'mouse' && e.button !== 0) return;
                    setShowPassword(true);
                  }}
                  onPointerUp={() => setShowPassword(false)}
                  onPointerLeave={() => setShowPassword(false)}
                  onPointerCancel={() => setShowPassword(false)}
                  onBlur={() => setShowPassword(false)}
                  onContextMenu={(e) => e.preventDefault()}
                  onKeyDown={(e) => {
                    if (e.key === ' ' || e.key === 'Enter') {
                      e.preventDefault();
                      setShowPassword(true);
                    }
                  }}
                  onKeyUp={(e) => {
                    if (e.key === ' ' || e.key === 'Enter') {
                      e.preventDefault();
                      setShowPassword(false);
                    }
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-input p-1.5 text-muted hover:bg-paper-2 hover:text-ink select-none touch-none"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-xs text-muted">
                Hold the eye icon to preview your password. Release or move away to mask.
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting || !isFirebaseConfigured}
              className="ws-key ws-key-primary w-full min-h-[42px]"
            >
              {submitting ? 'Verifying admin...' : 'Sign in as admin'}
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="grow border-t border-rule" />
            <span className="mx-3 shrink text-xs text-muted">or</span>
            <div className="grow border-t border-rule" />
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={submitting || !isFirebaseConfigured}
            className="ws-key w-full min-h-[40px] whitespace-nowrap"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
            </svg>
            <span>Continue with Google</span>
          </button>

          <p className="text-center text-xs text-muted">
            Restricted to authorized executives (<span className="font-medium text-ink-2">coo@samiti.org</span>,{' '}
            <span className="font-medium text-ink-2">08shravanipatil@gmail.com</span>). Students use the Workplace 360 mobile app.
          </p>
        </div>
      </div>

      <Modal
        open={resetOpen}
        title="Reset admin password"
        onClose={() => setResetOpen(false)}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <p className="text-xs text-ink-2">
            Enter your authorized Admin email address to receive a password reset link.
          </p>
          <div className="relative">
            <KeyRound
              className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="email"
              aria-label="Reset password email"
              required
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="coo@samiti.org"
              className="ws-input pl-9 pr-3"
            />
          </div>
          {resetStatus.message && (
            <div
              role="status"
              className={`rounded-input border p-3 text-xs flex items-start gap-2 ${
                resetStatus.type === 'success'
                  ? 'border-success text-success bg-key-face'
                  : 'border-error text-error bg-key-face'
              }`}
            >
              {resetStatus.type === 'success' && (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{resetStatus.message}</span>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setResetOpen(false)} className="ws-key">
              Close
            </button>
            <button type="submit" className="ws-key ws-key-primary">
              Send reset link
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
