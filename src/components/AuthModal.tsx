import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { ChevronLeft, Eye, EyeOff } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import {
  deriveDefaultDisplayName,
  validateAuthEmail,
  validateAuthPassword,
  type AuthSheetStep,
} from '../utils/authFlow';
import { buildOAuthProviderStartUrl } from '../utils/oauthNavigation';

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function AniListIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M24 17.53v2.421c0 .71-.391 1.101-1.1 1.101h-5l-.057-.165L11.84 3.736c.106-.502.46-.788 1.053-.788h2.422c.71 0 1.1.391 1.1 1.1v12.38H22.9c.71 0 1.1.392 1.1 1.101zM11.034 2.947l6.337 18.104h-4.918l-1.052-3.131H6.019l-1.077 3.131H0L6.361 2.948h4.673zm-.66 10.96-1.69-5.014-1.541 5.015h3.23z" />
    </svg>
  );
}

function MalIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M14.921 6.479c-.82 0-3.683 0-4.947 3.156-.662 1.652-.986 4.812.876 7.886l1.934-1.41s-.767-1.095-1.083-3.191h2.897l.022 3.19h2.604V8.835h-2.581v2.043l-2.46-.023s.413-2.408 2.877-2.336h2.454l-.572-2.04ZM0 6.528v9.624h2.348v-5.84l2.031 2.664 2.047-2.652v5.828h2.336V6.528H6.437L4.368 9.474 2.31 6.528Zm18.447.022v9.583h5.022L24 14.09h-3.232V6.55Z" />
    </svg>
  );
}

function KitsuIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M1.429 5.441a12.478 12.478 0 0 0 1.916 2.056c.011.011.022.011.022.022.452.387 1.313.947 1.937 1.173 0 0 3.886 1.496 4.091 1.582a1.4 1.4 0 0 0 .237.075.694.694 0 0 0 .808-.549c.011-.065.022-.172.022-.248V5.161c.011-.667-.205-1.679-.398-2.239 0-.011-.011-.022-.011-.032A11.979 11.979 0 0 0 8.824.36L8.781.285a.697.697 0 0 0-.958-.162c-.054.032-.086.075-.129.119L7.608.36a4.743 4.743 0 0 0-.786 3.412 8.212 8.212 0 0 0-.775.463c-.043.032-.42.291-.71.56A4.803 4.803 0 0 0 1.87 4.3c-.043.011-.097.021-.14.032-.054.022-.107.043-.151.076a.702.702 0 0 0-.193.958l.043.075zM8.222 1.07c.366.614.678 1.249.925 1.917-.495.086-.98.215-1.453.388a3.918 3.918 0 0 1 .528-2.305zM4.658 5.463a7.467 7.467 0 0 0-.893 1.216 11.68 11.68 0 0 1-1.453-1.55 3.825 3.825 0 0 1 2.346.334zm13.048-.302a7.673 7.673 0 0 0-2.347-.474 7.583 7.583 0 0 0-3.811.818l-.215.108v3.918c0 .054 0 .258-.032.431a1.535 1.535 0 0 1-.646.98 1.545 1.545 0 0 1-1.152.247 2.618 2.618 0 0 1-.409-.118 747.6 747.6 0 0 1-3.402-1.313 8.9 8.9 0 0 0-.323-.129 30.597 30.597 0 0 0-3.822 3.832l-.075.086a.698.698 0 0 0 .538 1.098.676.676 0 0 0 .42-.118c.011-.011.022-.022.043-.032 1.313-.947 2.756-1.712 4.284-2.325a.7.7 0 0 1 .818.13.704.704 0 0 1 .054.915l-.237.388a20.277 20.277 0 0 0-1.97 4.306l-.032.129a.646.646 0 0 0 .108.538.713.713 0 0 0 .549.301.657.657 0 0 0 .42-.118c.054-.043.108-.086.151-.14l.043-.065a18.95 18.95 0 0 1 1.765-2.153 20.156 20.156 0 0 1 10.797-6.018c.032-.011.065-.011.097-.011.237.011.42.215.409.452a.424.424 0 0 1-.344.398c-3.908.829-10.948 5.469-8.483 12.208.043.108.075.172.129.269a.71.71 0 0 0 .538.301.742.742 0 0 0 .657-.398c.398-.754 1.152-1.593 3.326-2.497 6.061-2.508 7.062-6.093 7.17-8.364v-.129a7.716 7.716 0 0 0-5.016-7.451zm-6.083 17.762c-.56-1.669-.506-3.283.151-4.823 1.26 2.035 3.456 2.207 3.456 2.207-2.25.937-3.133 1.863-3.607 2.616z" />
    </svg>
  );
}

function FuyuHeroLogo() {
  return (
    <div className="flex flex-col items-center select-none" aria-hidden="true">
      <svg className="h-14 w-40 text-white" viewBox="0 0 180 66" fill="none">
        <defs>
          <linearGradient id="fuyu-shooting-trail" x1="34" y1="26" x2="142" y2="29" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.15" />
            <stop offset="55%" stopColor="currentColor" stopOpacity="0.72" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="1" />
          </linearGradient>
        </defs>
        <path
          d="M34 26C57 6 112 5 138 26"
          stroke="url(#fuyu-shooting-trail)"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        <path
          d="M145 20.5L146.75 26.75L153 28.5L146.75 30.25L145 36.5L143.25 30.25L137 28.5L143.25 26.75Z"
          fill="currentColor"
        />
        <text
          x="88"
          y="50"
          textAnchor="middle"
          fill="currentColor"
          fontSize="28"
          fontWeight="800"
          letterSpacing="-0.03em"
          fontFamily="Plus Jakarta Sans, system-ui, -apple-system, sans-serif"
        >
          Fuyu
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
          MyFuyu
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
        Fuyu
      </span>
      <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-gray-400/80">
        <AniListIcon className="h-3.5 w-3.5" />
        AniList
      </span>
      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-tight text-gray-400/80">
        <MalIcon className="h-3.5 w-3.5" />
        MyAnimeList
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
  const location = useLocation();
  const {
    isAuthOpen,
    setAuthOpen,
    signUpWithEmail,
    signInWithEmail,
    signInWithKitsu,
    getPendingAuthPath,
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
    const returnTo =
      getPendingAuthPath() || `${location.pathname}${location.search}${location.hash}`;
    window.location.assign(buildOAuthProviderStartUrl(provider, returnTo));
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
          className="fixed inset-0 z-[60] flex flex-col justify-end overflow-hidden bg-black"
          onClick={() => setAuthOpen(false)}
          role="presentation"
        >
          {/* Full-screen black backdrop */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden bg-black">
            {backdropImageUrl && (
              <img
                src={backdropImageUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="h-full w-full scale-110 object-cover opacity-15 grayscale blur-2xl"
              />
            )}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(14, 14, 16, 0.78) 0%, rgba(4, 4, 5, 0.94) 24%, rgba(0, 0, 0, 1) 60%, rgba(0, 0, 0, 1) 100%)',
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
              <FuyuHeroLogo />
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
                    Log in to Fuyu with your Fuyu account.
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
                      New to Fuyu?{' '}
                      <span className="underline underline-offset-4">Create an account</span>
                    </button>
                  </div>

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
                      New to Fuyu?{' '}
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
                  Fuyu is part of the Fuyu Family of Companies.
                </p>
                <p className="mt-2 text-xs leading-relaxed text-neutral-500">
                  Fuyu lets you seamlessly log in and sync your watchlist across Fuyu, AniList, MyAnimeList, and Kitsu. By continuing, you agree to our Terms and Privacy Policy.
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
