import { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { ChevronLeft, Eye, EyeOff } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import {
  deriveDefaultDisplayName,
  validateAuthEmail,
  validateAuthPassword,
  type AuthSheetStep,
} from '../utils/authFlow';

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.6h5.1c-.2 1.2-.9 2.2-1.9 2.9l3.1 2.4c1.8-1.7 2.9-4.1 2.9-7 0-.7-.1-1.3-.2-1.9H12z"
      />
      <path
        fill="#34A853"
        d="M5.3 14.3l-.8.6-2.8 2.2C3.5 20.1 7.5 22.5 12 22.5c2.7 0 5-.9 6.7-2.4l-3.1-2.4c-.9.6-2 1-3.6 1-2.8 0-5.1-1.9-6-4.4z"
      />
      <path
        fill="#4A90E2"
        d="M3.2 6.9C2.4 8.5 2 10.2 2 12s.4 3.5 1.2 5.1l3.6-2.8C6.3 13.1 6 12.6 6 12s.3-1.1.7-1.6L3.2 6.9z"
      />
      <path
        fill="#FBBC05"
        d="M12 5.3c1.5 0 2.8.5 3.9 1.5l2.9-2.9C16.9 2.2 14.7 1.5 12 1.5 7.5 1.5 3.5 3.9 1.7 7.4l3.6 2.8C6.9 7.2 9.2 5.3 12 5.3z"
      />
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

function AnikuraHeroLogo() {
  return (
    <div className="flex flex-col items-center select-none" aria-hidden="true">
      <svg className="h-12 w-36 text-white" viewBox="0 0 180 62" fill="none">
        <path
          d="M28 24C52 5 118 4 146 28"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.92"
        />
        <circle cx="151" cy="31" r="2.2" fill="currentColor" opacity="0.92" />
        <text
          x="88"
          y="47"
          textAnchor="middle"
          fill="currentColor"
          fontSize="26"
          fontWeight="800"
          letterSpacing="-0.03em"
          fontFamily="Plus Jakarta Sans, system-ui, -apple-system, sans-serif"
        >
          Anikura
        </text>
      </svg>
    </div>
  );
}

function SheetBrandMark() {
  return (
    <div className="mb-6 flex items-center justify-center select-none" aria-hidden="true">
      <div className="inline-flex items-center gap-2 text-black">
        <svg className="h-7 w-7" viewBox="0 0 32 32" fill="none">
          <rect width="32" height="32" rx="9" fill="#000000" />
          <path
            d="M12.2 10.2L22.2 16L12.2 21.8V10.2Z"
            fill="#FFFFFF"
          />
        </svg>
        <span className="text-xl font-extrabold tracking-tight text-black">
          MyAnikura
        </span>
      </div>
    </div>
  );
}

function PartnerLogosStrip() {
  return (
    <div
      aria-hidden="true"
      className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-gray-400"
    >
      <span className="text-[12px] font-extrabold tracking-tight text-gray-400/80">
        Anikura
      </span>
      <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-gray-400/80">
        <AniListIcon className="h-3.5 w-3.5" />
        AniList
      </span>
      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold tracking-tight text-gray-400/80">
        <MalIcon className="h-3.5 w-3.5" />
        MAL
      </span>
      <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-gray-400/80">
        <KitsuIcon className="h-3.5 w-3.5" />
        Kitsu
      </span>
    </div>
  );
}

const SHEET_INPUT_CLASS =
  'w-full min-h-[52px] rounded-lg border-0 bg-gray-100 px-4 py-3.5 text-[15px] text-black outline-none transition placeholder:text-gray-500 focus:bg-gray-200/75 focus:outline-none focus:ring-2 focus:ring-black/15';

const SHEET_PRIMARY_BTN_CLASS =
  'flex min-h-[50px] w-full items-center justify-center rounded-full bg-black px-6 text-[15px] font-semibold text-white transition hover:bg-neutral-900 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black';

export function AuthModal() {
  const {
    isAuthOpen,
    setAuthOpen,
    signUpWithEmail,
    signInWithEmail,
    signInWithKitsu,
    trendingAnime,
    heroAnime,
    userProfile,
  } = useAppState();

  const reduceMotion = Boolean(useReducedMotion());

  const [step, setStep] = useState<AuthSheetStep>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [kitsuUsername, setKitsuUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const backdropAnime = heroAnime[0] || trendingAnime[0];
  const backdropImageUrl =
    backdropAnime?.bannerImage ||
    backdropAnime?.heroUrl ||
    backdropAnime?.posterUrl;

  useEffect(() => {
    if (!isAuthOpen) return;
    setStep('email');
    setEmail('');
    setPassword('');
    setShowPassword(false);
    setDisplayName(userProfile.name === 'Profile' ? '' : userProfile.name);
    setKitsuUsername('');
    setError(null);
    setBusy(false);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuthOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [isAuthOpen, setAuthOpen, userProfile.name]);

  const handleBackAction = () => {
    if (busy) return;
    if (step !== 'email') {
      setStep('email');
      setPassword('');
      setShowPassword(false);
      setError(null);
      return;
    }
    setAuthOpen(false);
  };

  const handleProvider = (provider: 'google' | 'anilist' | 'mal' | 'kitsu') => {
    if (busy) return;
    if (provider === 'kitsu') {
      setStep('kitsu');
      setPassword('');
      setShowPassword(false);
      setError(null);
      return;
    }
    setBusy(true);
    setError(null);
    const path =
      provider === 'anilist'
        ? '/api/auth/anilist'
        : provider === 'mal'
          ? '/api/auth/mal'
          : '/api/auth/google';
    window.location.assign(`${window.location.origin}${path}`);
  };

  const handleEmailContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const check = validateAuthEmail(email);
    if (!check.valid) {
      setError(check.error || 'Enter a valid email address.');
      return;
    }
    setEmail(check.normalized);
    setError(null);
    setPassword('');
    setShowPassword(false);
    setStep('password');
  };

  const handlePasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const emailCheck = validateAuthEmail(email);
    if (!emailCheck.valid) {
      setError(emailCheck.error || 'Enter a valid email address.');
      setStep('email');
      return;
    }
    const passCheck = validateAuthPassword(password, 'login');
    if (!passCheck.valid) {
      setError(passCheck.error || 'Enter your password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signInWithEmail({ email: emailCheck.normalized, password });
      setAuthOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid email or password.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const emailCheck = validateAuthEmail(email);
    if (!emailCheck.valid) {
      setError(emailCheck.error || 'Enter a valid email address.');
      setStep('email');
      return;
    }
    const passCheck = validateAuthPassword(password, 'signup');
    if (!passCheck.valid) {
      setError(passCheck.error || 'Password must be at least 10 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signUpWithEmail({
        email: emailCheck.normalized,
        password,
        name: displayName.trim() || deriveDefaultDisplayName(emailCheck.normalized),
      });
      setAuthOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create account.');
    } finally {
      setBusy(false);
    }
  };

  const handleKitsuSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const cleanUsername = kitsuUsername.trim();
    if (!cleanUsername || !password) {
      setError('Enter your Kitsu username or email and password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signInWithKitsu({ username: cleanUsername, password });
      setAuthOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kitsu sign-in failed.');
      setBusy(false);
    }
  };

  const sheetTransition = reduceMotion
    ? { duration: 0 }
    : { duration: 0.36, ease: [0.16, 1, 0.3, 1] as const };

  return (
    <AnimatePresence>
      {isAuthOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.24 }}
          className="fixed inset-0 z-[60] flex flex-col justify-end overflow-hidden bg-[#04151F]"
          onClick={() => setAuthOpen(false)}
          role="presentation"
        >
          {/* Full-screen dark immersive anime backdrop */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {backdropImageUrl && (
              <img
                src={backdropImageUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="h-full w-full scale-110 object-cover opacity-40 blur-2xl"
              />
            )}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(6, 36, 52, 0.82) 0%, rgba(4, 21, 31, 0.92) 32%, rgba(0, 0, 0, 0.96) 100%)',
              }}
            />
          </div>

          {/* Top Dark Header Zone (~20% height above the sheet) */}
          <div className="relative z-10 flex h-[20dvh] min-h-[120px] w-full flex-col justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 sm:px-8">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleBackAction();
                }}
                aria-label={step === 'email' ? 'Close sign in' : 'Back to email'}
                className="flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition hover:bg-white/25 active:scale-95 focus-visible:outline-2 focus-visible:outline-white"
              >
                <ChevronLeft className="h-6 w-6 stroke-[2.25]" />
              </button>
              <div className="h-11 w-11" aria-hidden="true" />
            </div>

            <div className="flex items-center justify-center pb-2">
              <AnikuraHeroLogo />
            </div>
          </div>

          {/* Anchored White Bottom Sheet (~80% height) */}
          <motion.div
            initial={reduceMotion ? { y: 0 } : { y: '100%' }}
            animate={{ y: 0 }}
            exit={reduceMotion ? { y: 0 } : { y: '100%' }}
            transition={sheetTransition}
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-sheet-title"
            onClick={(e) => e.stopPropagation()}
            className="relative z-20 flex h-[80dvh] w-full flex-col overflow-y-auto overscroll-contain rounded-t-3xl bg-white px-6 pt-7 pb-[max(2rem,env(safe-area-inset-bottom))] text-black shadow-[0_-18px_64px_rgba(0,0,0,0.65)] sm:mx-auto sm:max-w-lg sm:px-9"
          >
            {/* Centered App Brand Logo */}
            <SheetBrandMark />

            <AnimatePresence mode="wait" initial={false}>
              {step === 'email' && (
                <motion.div
                  key="step-email"
                  initial={reduceMotion ? false : { opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, x: 12 }}
                  transition={{ duration: 0.2 }}
                  className="flex flex-1 flex-col"
                >
                  <h2
                    id="auth-sheet-title"
                    className="text-3xl font-bold tracking-tight text-black leading-[1.15]"
                  >
                    Enter your email to continue
                  </h2>
                  <p className="mt-2.5 text-[15px] leading-relaxed text-neutral-600">
                    Log in to Anikura with your Anikura account.
                  </p>

                  {error && (
                    <div
                      role="alert"
                      className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-[13px] font-medium text-red-700"
                    >
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleEmailContinue} className="mt-6 space-y-4">
                    <div>
                      <label htmlFor="auth-email-input" className="sr-only">
                        Email
                      </label>
                      <input
                        id="auth-email-input"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Email"
                        autoComplete="email"
                        className={SHEET_INPUT_CLASS}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className={SHEET_PRIMARY_BTN_CLASS}
                    >
                      Continue
                    </button>
                  </form>

                  {/* Divider */}
                  <div className="relative my-6">
                    <div className="absolute inset-0 flex items-center" aria-hidden="true">
                      <div className="w-full border-t border-gray-200" />
                    </div>
                    <div className="relative flex justify-center">
                      <span className="bg-white px-3 text-xs font-semibold tracking-wider text-gray-400 uppercase">
                        OR
                      </span>
                    </div>
                  </div>

                  {/* Minimalist Circular Social Icons */}
                  <div className="flex items-start justify-center gap-5">
                    <div className="flex flex-col items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleProvider('google')}
                        aria-label="Continue with Google"
                        className="flex h-12 w-12 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-gray-200 bg-gray-50 transition hover:border-gray-300 hover:bg-gray-100 active:scale-95 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-black"
                      >
                        <GoogleIcon className="h-5 w-5" />
                      </button>
                      <span className="text-[11px] font-medium text-gray-500">Google</span>
                    </div>

                    <div className="flex flex-col items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleProvider('anilist')}
                        aria-label="Continue with AniList"
                        className="flex h-12 w-12 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-[#02A9FF] transition hover:border-gray-300 hover:bg-gray-100 active:scale-95 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-black"
                      >
                        <AniListIcon className="h-5 w-5" />
                      </button>
                      <span className="text-[11px] font-medium text-gray-500">AniList</span>
                    </div>

                    <div className="flex flex-col items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleProvider('mal')}
                        aria-label="Continue with MyAnimeList"
                        className="flex h-12 w-12 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-[#2E51A2] transition hover:border-gray-300 hover:bg-gray-100 active:scale-95 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-black"
                      >
                        <MalIcon className="h-5 w-5" />
                      </button>
                      <span className="text-[11px] font-medium text-gray-500">MAL</span>
                    </div>

                    <div className="flex flex-col items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleProvider('kitsu')}
                        aria-label="Continue with Kitsu"
                        className="flex h-12 w-12 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-[#FD755C] transition hover:border-gray-300 hover:bg-gray-100 active:scale-95 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-black"
                      >
                        <KitsuIcon className="h-5 w-5" />
                      </button>
                      <span className="text-[11px] font-medium text-gray-500">Kitsu</span>
                    </div>
                  </div>
                </motion.div>
              )}

              {step === 'password' && (
                <motion.div
                  key="step-password"
                  initial={reduceMotion ? false : { opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, x: -16 }}
                  transition={{ duration: 0.2 }}
                  className="flex flex-1 flex-col"
                >
                  <h2
                    id="auth-sheet-title"
                    className="text-3xl font-bold tracking-tight text-black leading-[1.15]"
                  >
                    Enter your password
                  </h2>
                  <div className="mt-2.5 flex items-center justify-between gap-3 text-[15px] text-neutral-600">
                    <span className="min-w-0 truncate">
                      Logging in as <strong className="font-semibold text-black">{email}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setStep('email');
                        setError(null);
                      }}
                      className="inline-flex min-h-[44px] shrink-0 items-center text-sm font-semibold text-neutral-500 underline underline-offset-4 hover:text-black"
                    >
                      Change
                    </button>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-[13px] font-medium text-red-700"
                    >
                      {error}
                    </div>
                  )}

                  <form onSubmit={handlePasswordSignIn} className="mt-5 space-y-4">
                    <div className="relative">
                      <label htmlFor="auth-password-input" className="sr-only">
                        Password
                      </label>
                      <input
                        id="auth-password-input"
                        type={showPassword ? 'text' : 'password'}
                        required
                        maxLength={128}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        autoComplete="current-password"
                        autoFocus
                        className={`${SHEET_INPUT_CLASS} pr-12`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1.5 top-1/2 flex h-11 w-11 min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-lg text-gray-500 hover:text-black"
                      >
                        {showPassword ? (
                          <EyeOff className="h-5 w-5" />
                        ) : (
                          <Eye className="h-5 w-5" />
                        )}
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className={SHEET_PRIMARY_BTN_CLASS}
                    >
                      {busy ? 'Logging in…' : 'Log In'}
                    </button>
                  </form>

                  <div className="mt-4 flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => {
                        setStep('signup');
                        setError(null);
                        setPassword('');
                        setShowPassword(false);
                      }}
                      className="min-h-[44px] px-3 text-sm font-semibold text-neutral-700 hover:text-black"
                    >
                      New to Anikura?{' '}
                      <span className="underline underline-offset-4">Create an account</span>
                    </button>
                  </div>
                </motion.div>
              )}

              {step === 'signup' && (
                <motion.div
                  key="step-signup"
                  initial={reduceMotion ? false : { opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, x: -16 }}
                  transition={{ duration: 0.2 }}
                  className="flex flex-1 flex-col"
                >
                  <h2
                    id="auth-sheet-title"
                    className="text-3xl font-bold tracking-tight text-black leading-[1.15]"
                  >
                    Create your account
                  </h2>
                  <div className="mt-2.5 flex items-center justify-between gap-3 text-[15px] text-neutral-600">
                    <span className="min-w-0 truncate">
                      Account <strong className="font-semibold text-black">{email}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setStep('email');
                        setError(null);
                      }}
                      className="inline-flex min-h-[44px] shrink-0 items-center text-sm font-semibold text-neutral-500 underline underline-offset-4 hover:text-black"
                    >
                      Change
                    </button>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-[13px] font-medium text-red-700"
                    >
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleCreateAccount} className="mt-5 space-y-3.5">
                    <div>
                      <label htmlFor="auth-name-input" className="sr-only">
                        Display Name
                      </label>
                      <input
                        id="auth-name-input"
                        type="text"
                        maxLength={60}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Display name (optional)"
                        autoComplete="nickname"
                        className={SHEET_INPUT_CLASS}
                      />
                    </div>

                    <div className="relative">
                      <label htmlFor="auth-signup-password-input" className="sr-only">
                        Password
                      </label>
                      <input
                        id="auth-signup-password-input"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={10}
                        maxLength={128}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Create a password (10+ characters)"
                        autoComplete="new-password"
                        autoFocus
                        className={`${SHEET_INPUT_CLASS} pr-12`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1.5 top-1/2 flex h-11 w-11 min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-lg text-gray-500 hover:text-black"
                      >
                        {showPassword ? (
                          <EyeOff className="h-5 w-5" />
                        ) : (
                          <Eye className="h-5 w-5" />
                        )}
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className={`${SHEET_PRIMARY_BTN_CLASS} mt-1`}
                    >
                      {busy ? 'Creating account…' : 'Create Account'}
                    </button>
                  </form>

                  <div className="mt-4 flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => {
                        setStep('password');
                        setError(null);
                        setPassword('');
                        setShowPassword(false);
                      }}
                      className="min-h-[44px] px-3 text-sm font-semibold text-neutral-700 hover:text-black"
                    >
                      Already have an account?{' '}
                      <span className="underline underline-offset-4">Log in</span>
                    </button>
                  </div>
                </motion.div>
              )}

              {step === 'kitsu' && (
                <motion.div
                  key="step-kitsu"
                  initial={reduceMotion ? false : { opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, x: -16 }}
                  transition={{ duration: 0.2 }}
                  className="flex flex-1 flex-col"
                >
                  <h2
                    id="auth-sheet-title"
                    className="text-3xl font-bold tracking-tight text-black leading-[1.15]"
                  >
                    Sign in with Kitsu
                  </h2>
                  <p className="mt-2.5 text-[15px] leading-relaxed text-neutral-600">
                    Use your Kitsu email or username to sync your anime library.
                  </p>

                  {error && (
                    <div
                      role="alert"
                      className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-[13px] font-medium text-red-700"
                    >
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleKitsuSubmit} className="mt-5 space-y-3.5">
                    <div>
                      <label htmlFor="auth-kitsu-user" className="sr-only">
                        Kitsu email or username
                      </label>
                      <input
                        id="auth-kitsu-user"
                        type="text"
                        required
                        value={kitsuUsername}
                        onChange={(e) => setKitsuUsername(e.target.value)}
                        placeholder="Kitsu email or username"
                        autoComplete="username"
                        autoFocus
                        className={SHEET_INPUT_CLASS}
                      />
                    </div>

                    <div className="relative">
                      <label htmlFor="auth-kitsu-pass" className="sr-only">
                        Kitsu password
                      </label>
                      <input
                        id="auth-kitsu-pass"
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        autoComplete="current-password"
                        className={`${SHEET_INPUT_CLASS} pr-12`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1.5 top-1/2 flex h-11 w-11 min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-lg text-gray-500 hover:text-black"
                      >
                        {showPassword ? (
                          <EyeOff className="h-5 w-5" />
                        ) : (
                          <Eye className="h-5 w-5" />
                        )}
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className={SHEET_PRIMARY_BTN_CLASS}
                    >
                      {busy ? 'Signing in…' : 'Continue with Kitsu'}
                    </button>
                  </form>

                  <div className="mt-4 flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => {
                        setStep('email');
                        setError(null);
                      }}
                      className="min-h-[44px] px-3 text-sm font-semibold text-neutral-600 underline underline-offset-4 hover:text-black"
                    >
                      Back to all sign-in options
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Footer */}
            <footer className="mt-auto pt-6">
              <div className="border-t border-gray-200 pt-5">
                <p className="text-[14px] font-bold leading-snug text-neutral-800">
                  Anikura is part of the Anikura Family of Companies.
                </p>
                <p className="mt-2 text-xs leading-relaxed text-neutral-500">
                  Anikura lets you seamlessly log in and sync your watchlist across Anikura, AniList, MyAnimeList, and Kitsu. By continuing, you agree to our Terms and Privacy Policy.
                </p>
                <PartnerLogosStrip />
              </div>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
