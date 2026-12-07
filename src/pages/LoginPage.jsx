import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Lock, Mail, AlertTriangle, CheckCircle2, KeyRound, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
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
    <div className="min-h-screen flex items-center justify-center bg-[#F1F5F9] p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#CBD5E1] bg-white shadow-xl overflow-hidden">
        <div className="bg-[#1E3A8A] px-6 py-7 text-center text-white">
          <img
            src="/samiti-logo.png"
            alt="Student Welfare Foundation"
            className="mx-auto h-16 w-16 rounded-2xl bg-white p-1.5 object-contain shadow"
          />
          <h1 className="mt-4 text-2xl font-bold tracking-wide">WORKSYNC</h1>
          <p className="mt-1 text-xs text-blue-100">
            Student Welfare Foundation • Digital Team Admin Portal
          </p>
        </div>

        <div className="p-6 space-y-5">
          {!isFirebaseConfigured && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 text-[#B45309]" />
                Firebase Web SDK Configuration Required
              </div>
              <p>
                Copy <code className="font-mono bg-amber-100 px-1 rounded">.env.local.example</code> to{' '}
                <code className="font-mono bg-amber-100 px-1 rounded">.env.local</code> and add your{' '}
                <code className="font-mono bg-amber-100 px-1 rounded">worksync-429ab</code> Web App keys
                ({missingFirebaseKeys.join(', ')}).
              </p>
            </div>
          )}

          {errorBanner && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-[#B91C1C]">
              {errorBanner}
            </div>
          )}

          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Authorized Admin Email *
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#64748B] absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="coo@samiti.org"
                  className="w-full rounded-xl border border-[#CBD5E1] pl-9 pr-3 py-2.5 text-sm text-[#0F172A] focus:border-[#1E3A8A] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Password *
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#64748B] absolute left-3 top-3 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-xl border border-[#CBD5E1] pl-9 pr-10 py-2.5 text-sm text-[#0F172A] focus:border-[#1E3A8A] focus:outline-none"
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
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#1E3A8A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] select-none touch-none"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setResetEmail(email);
                  setResetStatus({ type: '', message: '' });
                  setResetOpen(true);
                }}
                className="text-xs font-semibold text-[#1E3A8A] hover:underline"
              >
                Forgot Password?
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting || !isFirebaseConfigured}
              className="w-full rounded-xl bg-[#1E3A8A] py-2.5 text-sm font-semibold text-white hover:bg-[#172554] disabled:opacity-50 transition"
            >
              {submitting ? 'Verifying Admin...' : 'Sign In as Admin'}
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="grow border-t border-[#E2E8F0]" />
            <span className="mx-3 shrink text-xs font-semibold uppercase text-[#64748B]">OR</span>
            <div className="grow border-t border-[#E2E8F0]" />
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={submitting || !isFirebaseConfigured}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white py-2.5 text-sm font-semibold text-[#0F172A] hover:bg-slate-50 disabled:opacity-50 transition"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24">
              <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
            </svg>
            Continue with Google
          </button>

          <p className="text-center text-[11px] text-[#64748B]">
            Restricted to authorized executives (<span className="font-semibold">coo@samiti.org</span>,{' '}
            <span className="font-semibold">08shravanipatil@gmail.com</span>). Students use the WorkSync mobile app.
          </p>
        </div>
      </div>

      <Modal
        open={resetOpen}
        title="Reset Admin Password"
        onClose={() => setResetOpen(false)}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <p className="text-xs text-[#475569]">
            Enter your authorized Admin email address to receive a password reset link.
          </p>
          <div className="relative">
            <KeyRound className="h-4 w-4 text-[#64748B] absolute left-3 top-3" />
            <input
              type="email"
              required
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="coo@samiti.org"
              className="w-full rounded-xl border border-[#CBD5E1] pl-9 pr-3 py-2.5 text-sm"
            />
          </div>
          {resetStatus.message && (
            <div
              className={`rounded-xl p-3 text-xs flex items-start gap-2 ${
                resetStatus.type === 'success'
                  ? 'bg-[#DCFCE7] text-[#15803D]'
                  : 'bg-red-50 text-[#B91C1C]'
              }`}
            >
              {resetStatus.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />}
              <span>{resetStatus.message}</span>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResetOpen(false)}
              className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#334155]"
            >
              Close
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172554]"
            >
              Send Reset Link
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
