import React, { useState } from 'react';
import { Modal, PrimaryButton, SecondaryButton, SafeImage, inputClass, labelClass } from './UI';
import { useApp } from '../context/AppContext';
import { Lock, Mail, ArrowLeft } from 'lucide-react';

export function AuthModal() {
  const { authModalOpen, setAuthModalOpen, signInGoogle, signInEmail, resetPassword, settings } = useApp();
  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      await signInGoogle();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes('popup-closed-by-user')) {
        setError('Sign-in popup was closed before completing login.');
      } else {
        setError('Unable to complete Google sign-in. Please allow popups and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await signInEmail(email, password);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Email/Password sign-in is not yet enabled in the Firebase Console. Please use Google Sign-In below, or enable Email/Password under Firebase Console → Authentication → Sign-in method.'
        );
      } else if (msg.includes('invalid-credential') || msg.includes('wrong-password') || msg.includes('user-not-found')) {
        setError('Incorrect email address or password. Contact the Choir Secretary if your account is not yet activated.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      await resetPassword(email);
      setInfo('If an account exists for this email, a password reset link has been sent.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed')) {
        setError('Enable Email/Password sign-in in Firebase Console to send password recovery links.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={authModalOpen}
      onClose={() => {
        setAuthModalOpen(false);
        setError('');
        setInfo('');
        setMode('login');
      }}
      title={mode === 'login' ? 'Member & Leadership Portal' : 'Password Recovery'}
      subtitle="Accounts are initiated by the Choir Secretary or System Administrator."
      maxWidth="max-w-md"
    >
      <div className="flex flex-col items-center mb-6">
        <div className="w-16 h-16 rounded-full border border-slate-200 overflow-hidden bg-white mb-3 p-1">
          <SafeImage src={settings.logoUrl} alt={settings.choirName} className="w-full h-full object-contain rounded-full" />
        </div>
        <div className="font-serif text-lg font-semibold text-[#122B56]">{settings.choirName}</div>
        <div className="text-xs text-slate-500">{settings.churchName}</div>
      </div>

      {error && (
        <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
          {error}
        </div>
      )}
      {info && (
        <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 leading-relaxed">
          {info}
        </div>
      )}

      {mode === 'login' ? (
        <div className="space-y-4">
          <SecondaryButton
            onClick={handleGoogle}
            disabled={loading}
            className="w-full py-2.5 text-sm border-slate-300"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            Sign in with Google Account
          </SecondaryButton>

          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="flex-1 h-px bg-slate-200" />
            <span>or sign in with email</span>
            <span className="flex-1 h-px bg-slate-200" />
          </div>

          <form onSubmit={handleEmailLogin} className="space-y-3.5">
            <div>
              <label className={labelClass}>Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="member@ashongmanestatesda.org"
                  className={`${inputClass} pl-9`}
                />
              </div>
            </div>
            <div>
              <label className={labelClass}>Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={`${inputClass} pl-9`}
                />
              </div>
            </div>
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setError('');
                }}
                className="text-xs text-[#122B56] hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
            <PrimaryButton type="submit" disabled={loading} className="w-full py-2.5 text-sm">
              {loading ? 'Signing in...' : 'Sign In'}
            </PrimaryButton>
          </form>

          <p className="text-[11px] text-center text-slate-500 pt-2 border-t border-slate-100 leading-relaxed">
            Public self-registration is disabled. Registered choir members receive portal access directly from the Choir Secretary or Administrator.
          </p>
        </div>
      ) : (
        <form onSubmit={handleReset} className="space-y-4">
          <div>
            <label className={labelClass}>Registered Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className={inputClass}
            />
          </div>
          <PrimaryButton type="submit" disabled={loading} className="w-full py-2.5 text-sm">
            {loading ? 'Sending link...' : 'Send Password Reset Link'}
          </PrimaryButton>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
              setInfo('');
            }}
            className="w-full flex items-center justify-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 py-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Sign In
          </button>
        </form>
      )}
    </Modal>
  );
}
