import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Apple, Mail, X } from 'lucide-react';
import { useAppState, type AuthProviderId } from '../context/AppStateContext';

const PROVIDER_LABELS: Record<AuthProviderId, string> = {
  telegram: 'Telegram',
  x: 'X',
  apple: 'Apple',
  anilist: 'AniList',
  mal: 'MyAnimeList',
  email: 'Email',
  guest: 'Guest',
};

function TelegramIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M9.78 15.33 9.4 19.7c.55 0 .79-.24 1.08-.52l2.6-2.48 5.4 3.97c.99.55 1.7.26 1.96-.91L22.9 4.7c.34-1.57-.57-2.2-1.54-1.83L2.3 9.7c-1.51.58-1.49 1.4-.26 1.77l4.93 1.54 11.45-7.21c.54-.33 1.03-.15.63.21L9.78 15.33Z" />
    </svg>
  );
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.74l7.726-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" />
    </svg>
  );
}

function AniListIcon({ className }: { className?: string }) {
  return (
    <span className={`font-black tracking-tight ${className ?? ''}`} aria-hidden="true">
      A<span className="text-[#02A9FF]">L</span>
    </span>
  );
}

function MalIcon({ className }: { className?: string }) {
  return (
    <span className={`font-black tracking-tight ${className ?? ''}`} aria-hidden="true">
      MAL
    </span>
  );
}

export function AuthModal() {
  const {
    isAuthOpen,
    setAuthOpen,
    signInWithProvider,
    signUpWithEmail,
    signInWithEmail,
    userProfile,
  } = useAppState();

  const [mode, setMode] = useState<'signin' | 'signup' | 'email-signin' | 'email-signup' | 'kitsu'>('signin');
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

  const handleProvider = async (provider: AuthProviderId) => {
    if (busy) return;
    if (provider === 'anilist') {
      setBusy(true);
      setError(null);
      window.location.assign(`${window.location.origin}/api/auth/anilist`);
      return;
    }
    if (provider === 'mal') {
      setBusy(true);
      setError(null);
      window.location.assign(`${window.location.origin}/api/auth/mal`);
      return;
    }
    if (provider === 'google') {
      setBusy(true);
      setError(null);
      window.location.assign(`${window.location.origin}/api/auth/google`);
      return;
    }
    if (provider === 'apple') {
      setBusy(true);
      setError(null);
      window.location.assign(`${window.location.origin}/api/auth/apple`);
      return;
    }
    if (provider === 'kitsu') {
      setMode('kitsu');
      setError(null);
      return;
    }
    if (provider === 'telegram' || provider === 'x') {
      setError(
        provider === 'telegram'
          ? 'Telegram login needs a bot token (BotFather) + domain setup. Not configured yet.'
          : 'X login needs a Twitter Developer app (OAuth 2.0). Not configured yet.'
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signInWithProvider(provider);
      setAuthOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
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

  const isEmailMode = mode === 'email-signin' || mode === 'email-signup';
  const isSignup = mode === 'signup' || mode === 'email-signup';
  const title = isSignup ? 'Create account' : isEmailMode ? 'Sign in with email' : 'Welcome back';
  const subtitle = isSignup
    ? 'Save your lists, progress, and favorites across devices.'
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
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-0 backdrop-blur-md sm:items-center sm:p-4"
          onClick={() => setAuthOpen(false)}
          role="presentation"
        >
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-t-3xl border border-white/10 bg-[#121214] px-5 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-5 shadow-2xl sm:rounded-3xl sm:px-6 sm:pb-6 sm:pt-6"
          >
            <button
              type="button"
              onClick={() => setAuthOpen(false)}
              aria-label="Close sign in"
              className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full text-white/70 transition-transform hover:bg-white/10 hover:text-white active:scale-95"
            >
              <X className="h-5 w-5" />
            </button>

            <h2 id="auth-modal-title" className="text-center text-[28px] font-bold tracking-tight text-white">
              {title}
            </h2>
            <p className="mt-1.5 text-center text-[14px] leading-snug text-white/55">{subtitle}</p>

            {error && (
              <p role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-center text-sm text-red-300">
                {error}
              </p>
            )}

            {mode === 'kitsu' ? (
              <form
                className="mt-6 space-y-3"
                onSubmit={async (e) => {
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
                    // Reuse email session path via token in URL-style handler
                    const url = new URL(window.location.href);
                    url.searchParams.set('auth_token', data.token);
                    url.searchParams.set('provider', 'kitsu');
                    url.searchParams.set('import_lists', '1');
                    window.location.replace(url.toString());
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Kitsu sign-in failed');
                    setBusy(false);
                  }
                }}
              >
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-white/55">Kitsu email or username</span>
                  <input
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-white/12 bg-white/6 px-4 py-3 text-sm text-white outline-none ring-[#FD755C] placeholder:text-white/35 focus:ring-2"
                    placeholder="you@example.com"
                    autoComplete="username"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-white/55">Password</span>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-white/12 bg-white/6 px-4 py-3 text-sm text-white outline-none ring-[#FD755C] placeholder:text-white/35 focus:ring-2"
                    placeholder="Kitsu password"
                    autoComplete="current-password"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#FD755C] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
                >
                  {busy ? 'Signing in…' : 'Sign in with Kitsu'}
                </button>
                <button
                  type="button"
                  onClick={() => { setMode('signin'); setError(null); }}
                  className="w-full py-2 text-center text-sm font-medium text-white/55 transition-colors hover:text-white"
                >
                  Back to all options
                </button>
              </form>
            ) : isEmailMode ? (
              <form onSubmit={handleEmailSubmit} className="mt-6 space-y-3">
                {mode === 'email-signup' && (
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-white/50">Display name</span>
                    <input
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Your name"
                      autoComplete="nickname"
                      className="w-full rounded-xl border border-white/12 bg-white/6 px-4 py-3 text-sm text-white outline-none ring-[#0A84FF] placeholder:text-white/35 focus:ring-2"
                    />
                  </label>
                )}
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-white/50">Email</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="w-full rounded-xl border border-white/12 bg-white/6 px-4 py-3 text-sm text-white outline-none ring-[#0A84FF] placeholder:text-white/35 focus:ring-2"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-white/50">Password</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    autoComplete={mode === 'email-signup' ? 'new-password' : 'current-password'}
                    className="w-full rounded-xl border border-white/12 bg-white/6 px-4 py-3 text-sm text-white outline-none ring-[#0A84FF] placeholder:text-white/35 focus:ring-2"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#0A84FF] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
                >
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
                  onClick={() => { setMode('signin'); setError(null); }}
                  className="w-full py-2 text-center text-sm font-medium text-white/55 transition-colors hover:text-white"
                >
                  Back to all options
                </button>
              </form>
            ) : (
              <div className="mt-6 space-y-2.5">
                <button type="button" disabled={busy} onClick={() => handleProvider('telegram')} className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#2AABEE] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60">
                  <TelegramIcon className="h-[18px] w-[18px]" />
                  Continue with Telegram
                </button>
                <button type="button" disabled={busy} onClick={() => handleProvider('x')} className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl bg-black text-[15px] font-semibold text-white ring-1 ring-white/20 transition-transform active:scale-[0.98] disabled:opacity-60">
                  <XIcon className="h-4 w-4" />
                  Continue with X
                </button>
                <button type="button" disabled={busy} onClick={() => handleProvider('apple')} className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl bg-white text-[15px] font-semibold text-black transition-transform active:scale-[0.98] disabled:opacity-60">
                  <Apple className="h-[18px] w-[18px]" strokeWidth={2.25} />
                  Continue with Apple
                </button>
                <div className="grid grid-cols-2 gap-2.5">
                  <button type="button" disabled={busy} onClick={() => handleProvider('anilist')} className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#1B1F3B] text-[14px] font-semibold text-white ring-1 ring-white/10 transition-transform active:scale-[0.98] disabled:opacity-60">
                    <AniListIcon className="text-[15px]" />
                    AniList
                  </button>
                  <button type="button" disabled={busy} onClick={() => handleProvider('mal')} className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#2E51A2] text-[14px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60">
                    <MalIcon className="text-[13px]" />
                    MyAnimeList
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button type="button" disabled={busy} onClick={() => handleProvider('google')} className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-white text-[14px] font-semibold text-black transition-transform active:scale-[0.98] disabled:opacity-60">
                    Google
                  </button>
                  <button type="button" disabled={busy} onClick={() => handleProvider('kitsu')} className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#FD755C] text-[14px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60">
                    Kitsu
                  </button>
                </div>
                <button type="button" disabled={busy} onClick={() => { setMode(isSignup ? 'email-signup' : 'email-signin'); setError(null); }} className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl bg-white/10 text-[15px] font-semibold text-white transition-transform hover:bg-white/14 active:scale-[0.98] disabled:opacity-60">
                  <Mail className="h-4 w-4" />
                  {isSignup ? 'Sign up with email' : 'Continue with email'}
                </button>
              </div>
            )}

            {!isEmailMode && (
              <p className="mt-5 text-center text-[13px] text-white/50">
                {isSignup ? (
                  <>
                    Already have an account?{' '}
                    <button type="button" onClick={() => { setMode('signin'); setError(null); }} className="font-semibold text-[#0A84FF] transition-colors hover:text-[#5AC8FA]">
                      Sign in
                    </button>
                  </>
                ) : (
                  <>
                    New here?{' '}
                    <button type="button" onClick={() => { setMode('signup'); setError(null); }} className="font-semibold text-[#0A84FF] transition-colors hover:text-[#5AC8FA]">
                      Create an account
                    </button>
                  </>
                )}
              </p>
            )}

            <p className="mt-4 text-center text-[11px] leading-relaxed text-white/35">
              By continuing, you agree to the Terms and Privacy Policy.
              <span className="mt-1 block text-white/25">
                Email accounts are stored on this server
                {userProfile.provider ? ` · ${PROVIDER_LABELS[userProfile.provider] ?? userProfile.provider}` : ''}.
              </span>
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
