import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Lock, ArrowLeft } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';

interface ProtectedRouteProps {
  children: ReactNode;
  sectionName?: string;
}

export function ProtectedRoute({
  children,
  sectionName = 'account pages',
}: ProtectedRouteProps) {
  const location = useLocation();
  const { isAuthenticated, isAuthChecking, requestAuth } = useAppState();

  if (isAuthChecking) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-white"
      >
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white" />
        <p className="mt-4 text-sm font-medium text-white/60">
          Verifying session…
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    const targetPath = `${location.pathname}${location.search}`;
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-black px-6 py-16 text-center text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.08),transparent_55%)]"
        />

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10 flex w-full max-w-md flex-col items-center rounded-3xl border border-white/12 bg-zinc-950/90 p-8 shadow-2xl backdrop-blur-xl"
        >
          <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Sign in required
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
            Log in or create a Fuyu account to access your {sectionName}.
          </p>

          <div className="mt-7 flex w-full flex-col gap-3">
            <button
              type="button"
              onClick={() => requestAuth(targetPath)}
              className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-white px-6 text-[15px] font-bold text-black transition hover:bg-neutral-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Log In
            </button>

            <Link
              to="/"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-6 text-sm font-semibold text-white/85 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Home</span>
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  return <>{children}</>;
}
