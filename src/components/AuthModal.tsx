import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mail, X } from 'lucide-react';
import { useAppState, type AuthProviderId } from '../context/AppStateContext';

const PROVIDER_LABELS: Partial<Record<AuthProviderId, string>> = {
  anilist: 'AniList',
  mal: 'MyAnimeList',
  google: 'Google',
  kitsu: 'Kitsu',
  email: 'Email',
  guest: 'Guest',
};

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#EA4335" d="M12 10.2v3.6h5.1c-.2 1.2-.9 2.2-1.9 2.9l3.1 2.4c1.8-1.7 2.9-4.1 2.9-7 0-.7-.1-1.3-.2-1.9H12z" />
      <path fill="#34A853" d="M5.3 14.3l-.8.6-2.8 2.2C3.5 20.1 7.5 22.5 12 22.5c2.7 0 5-.9 6.7-2.4l-3.1-2.4c-.9.6-2 1-3.6 1-2.8 0-5.1-1.9-6-4.4z" />
      <path fill="#4A90E2" d="M3.2 6.9C2.4 8.5 2 10.2 2 12s.4 3.5 1.2 5.1l3.6-2.8C6.3 13.1 6 12.6 6 12s.3-1.1.7-1.6L3.2 6.9z" />
      <path fill="#FBBC05" d="M12 5.3c1.5 0 2.8.5 3.9 1.5l2.9-2.9C16.9 2.2 14.7 1.5 12 1.5 7.5 1.5 3.5 3.9 1.7 7.4l3.6 2.8C6.9 7.2 9.2 5.3 12 5.3z" />
    </svg>
  );
}

function AniListIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M6.4 3h2.3l5.8 15.2h-2.5l-1.3-3.5H5.4L4.1 18.2H1.6L6.4 3zm1.1 9.3l-1.8-4.9-1.8 4.9h3.6zM17.2 18.2V8.9h4.6V6.7H14.9v11.5h2.3z" />
    </svg>
  );
}

function MalIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M3 5.5h2.2l2.1 7.4L9.5 5.5H12l2.2 7.4L16.3 5.5H18.5v13h-2.1v-7.3l-1.9 7.3h-2.2L10.3 11.2 8.2 18.2H6L4.1 11v7.5H2V5.5h1z" />
    </svg>
  );
}

function KitsuIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M4 4h3.2l4.1 6.2L15.5 4H19l-5.4 8 5.8 8h-3.3l-4.4-6.4L7.2 20H4l5.7-8L4 4z" />
    </svg>
  );
}

function SakuraMark() {
  return (
    <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.35)] backdrop-blur-xl">
      <span className="text-2xl leading-none" aria-hidden="true">
        {'🌸'}
      </span>
    </div>
  );
}

const glassPanel =
  'relative w-full max-w-md overflow-hidden rounded-t-[28px] border border-white/15 bg-white/[0.08] px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 shadow-[0_24px_80px_rgba(0,0,0,0.55)] backdrop-blur-2xl sm:rounded-[28px] sm:px-6';

const glassInput =
  'w-full rounded-2xl border border-white/12 bg-white/[0.07] px-4 py-3.5 text-sm text-white outline-none placeholder:text-white/35 transition focus:border-white/25 focus:bg-white/[0.1] focus:ring-2 focus:ring-[#0A84FF]/40';

const primaryBtn =
  'flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#0A84FF] text-[15px] font-semibold text-white shadow-[0_8px_24px_rgba(10,132,255,0.35)] transition active:scale-[0.98] disabled:opacity-60';

export function AuthModal() {
  const { isAuthOpen, setAuthOpen, signUpWithEmail, signInWithEmail, userProfile } = useAppState();

  const [mode, setMode] = useState<
    'signin' | 'signup' | 'email-signin' | 'email-signup' | 'kitsu'
  >('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthOpen) return;
    setMode('signin');
    setEmail('');
    setPassword('');
    setDisplayName(userProfile.name === 'Profile' ? '' : userProfile.name);
    setError(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuthOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isAuthOpen, setAuthOpen, userProfile.name]);

  const handleProvider = (provider: 'anilist' | 'mal' | 'google' | 'kitsu') => {
    if (busy) return;
    if (provider === 'kitsu') {
      setMode('kitsu');
      setError(null);
      return;
    }
    setBusy(true);
    setError(null);
    const path =
      provider === 'anilist' ? '/api/auth/anilist' : provider === 'mal' ? '/api/auth/mal' : '/api/auth/google';
    window.location.assign(`${window.location.origin}${path}`);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (mode === 'email-signup') {
        await signUpWithEmail({
          email: cleanEmail,
          password,
          name: displayName.trim() || cleanEmail.split('@')[0],
        });
      } else {
        await signInWithEmail({ email: cleanEmail, password });
      }
      setAuthOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleKitsuSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/kitsu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Kitsu sign-in failed');
      const url = new URL(window.location.href);
      url.searchParams.set('auth_token', data.token);
      url.searchParams.set('provider', 'kitsu');
      url.searchParams.set('import_lists', '1');
      window.location.replace(url.toString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kitsu sign-in failed');
      setBusy(false);
    }
  };

  const isEmailMode = mode === 'email-signin' || mode === 'email-signup';
  const isSignup = mode === 'signup' || mode === 'email-signup';
  const isKitsu = mode === 'kitsu';

  const title = isKitsu
    ? 'Sign in with Kitsu'
    : isSignup
      ? 'Create account'
      : isEmailMode
        ? 'Sign in with email'
        : 'Welcome back';

  const subtitle = isKitsu
    ? 'Use your Kitsu email or username to import your library.'
    : isSignup
      ? 'Save lists, progress, and favorites across devices.'
      : isEmailMode
        ? 'Enter your email and password to continue.'
        : 'Sign in to pick up where you left off.';

  return (
    <AnimatePresence>
      {isAuthOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-0 backdrop-blur-xl sm:items-center sm:p-4"
          onClick={() => setAuthOpen(false)}
          role="presentation"
        >
          <motion.div
            initial={{ opacity: 0, y: 32, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-title"
            onClick={(e) => e.stopPropagation()}
            className={glassPanel}
          >
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-white/12 to-transparent"
              aria-hidden
            />

            <button
              type="button"
              onClick={() => setAuthOpen(false)}
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/10 text-white/70 backdrop-blur-md transition hover:bg-white/15 hover:text-white"
              aria-label="Close"
            >
              <X className="h-4 w-4" strokeWidth={2.25} />
            </button>

            <div className="relative text-center">
              <SakuraMark />
              <h2 id="auth-modal-title" className="text-[22px] font-semibold tracking-tight text-white">
                {title}
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-white/55">{subtitle}</p>
            </div>

            {error && (
              <div className="relative mt-4 rounded-2xl border border-red-400/25 bg-red-500/15 px-3.5 py-2.5 text-center text-[13px] text-red-100 backdrop-blur-md">
                {error}
              </div>
            )}

            {isKitsu ? (
              <form className="relative mt-6 space-y-3" onSubmit={handleKitsuSubmit}>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-white/50">Kitsu email or username</span>
                  <input
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={glassInput}
                    placeholder="you@example.com"
                    autoComplete="username"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-white/50">Password</span>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={glassInput}
                    placeholder="Kitsu password"
                    autoComplete="current-password"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#FD755C] text-[15px] font-semibold text-white shadow-[0_8px_24px_rgba(253,117,92,0.35)] transition active:scale-[0.98] disabled:opacity-60"
                >
                  <KitsuIcon className="h-4 w-4" />
                  {busy ? 'Signing in…' : 'Continue with Kitsu'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                  }}
                  className="w-full py-2 text-center text-sm font-medium text-white/50 transition hover:text-white"
                >
                  Back to all options
                </button>
              </form>
            ) : isEmailMode ? (
              <form className="relative mt-6 space-y-3" onSubmit={handleEmailSubmit}>
                {mode === 'email-signup' && (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-white/50">Display name</span>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className={glassInput}
                      placeholder="Optional"
                      autoComplete="nickname"
                    />
                  </label>
                )}
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-white/50">Email</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={glassInput}
                    placeholder="you@example.com"
                    autoComplete="email"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-white/50">Password</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={glassInput}
                    placeholder="At least 6 characters"
                    autoComplete={mode === 'email-signup' ? 'new-password' : 'current-password'}
                  />
                </label>
                <button type="submit" disabled={busy} className={primaryBtn}>
                  {busy
                    ? mode === 'email-signup'
                      ? 'Creating account…'
                      : 'Signing in…'
                    : mode === 'email-signup'
                      ? 'Create account'
                      : 'Sign in'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode(isSignup ? 'signup' : 'signin');
                    setError(null);
                  }}
                  className="w-full py-2 text-center text-sm font-medium text-white/50 transition hover:text-white"
                >
                  Back to all options
                </button>
              </form>
            ) : (
              <div className="relative mt-6 space-y-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleProvider('google')}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-white/12 bg-white text-[15px] font-semibold text-neutral-900 shadow-[0_8px_24px_rgba(0,0,0,0.25)] transition active:scale-[0.98] disabled:opacity-60"
                >
                  <GoogleIcon className="h-5 w-5" />
                  Continue with Google
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleProvider('anilist')}
                    className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#1B1F3B]/90 text-[14px] font-semibold text-white backdrop-blur-md transition active:scale-[0.98] disabled:opacity-60"
                  >
                    <AniListIcon className="h-4 w-4 text-[#02A9FF]" />
                    AniList
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleProvider('mal')}
                    className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#2E51A2]/95 text-[14px] font-semibold text-white backdrop-blur-md transition active:scale-[0.98] disabled:opacity-60"
                  >
                    <MalIcon className="h-4 w-4" />
                    MAL
                  </button>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleProvider('kitsu')}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-white/10 bg-[#FD755C]/95 text-[15px] font-semibold text-white shadow-[0_8px_24px_rgba(253,117,92,0.25)] transition active:scale-[0.98] disabled:opacity-60"
                >
                  <KitsuIcon className="h-4 w-4" />
                  Continue with Kitsu
                </button>

                <div className="relative py-1.5">
                  <div className="absolute inset-0 flex items-center" aria-hidden>
                    <div className="w-full border-t border-white/10" />
                  </div>
                  <div className="relative flex justify-center">
                    <span className="bg-transparent px-3 text-[11px] font-medium uppercase tracking-wider text-white/35">
                      or
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMode(isSignup ? 'email-signup' : 'email-signin');
                    setError(null);
                  }}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-white/12 bg-white/[0.08] text-[15px] font-semibold text-white backdrop-blur-md transition hover:bg-white/[0.12] active:scale-[0.98] disabled:opacity-60"
                >
                  <Mail className="h-4 w-4" />
                  {isSignup ? 'Sign up with email' : 'Continue with email'}
                </button>
              </div>
            )}

            {!isEmailMode && !isKitsu && (
              <p className="relative mt-5 text-center text-[13px] text-white/50">
                {isSignup ? (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('signin');
                        setError(null);
                      }}
                      className="font-semibold text-[#5AC8FA] transition hover:text-white"
                    >
                      Sign in
                    </button>
                  </>
                ) : (
                  <>
                    New to Anikura?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('signup');
                        setError(null);
                      }}
                      className="font-semibold text-[#FF8AD8] transition hover:text-white"
                    >
                      Create an account
                    </button>
                  </>
                )}
              </p>
            )}

            <p className="relative mt-4 text-center text-[11px] leading-relaxed text-white/30">
              By continuing, you agree to the Anikura Terms and Privacy Policy.
              {userProfile.provider ? (
                <span className="mt-1 block text-white/20">
                  Signed in via {PROVIDER_LABELS[userProfile.provider] ?? userProfile.provider}
                </span>
              ) : null}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
