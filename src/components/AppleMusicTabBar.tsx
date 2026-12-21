import { useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, Tv, Clapperboard, Library, User } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';

const TABS = [
  {
    value: 'home',
    to: '/',
    label: 'Home',
    icon: Home,
    match: (p: string) => p === '/' || p.startsWith('/anime'),
  },
  {
    value: 'series',
    to: '/tv',
    label: 'Series',
    icon: Tv,
    match: (p: string) =>
      p.startsWith('/tv') || p.startsWith('/schedule') || p.startsWith('/discover'),
  },
  {
    value: 'movies',
    to: '/movies',
    label: 'Movies',
    icon: Clapperboard,
    match: (p: string) => p.startsWith('/movies'),
  },
  {
    value: 'library',
    to: '/my',
    label: 'Library',
    icon: Library,
    match: (p: string) =>
      p.startsWith('/my') || p.startsWith('/library') || p.startsWith('/continue-watching'),
  },
  {
    value: 'profile',
    to: '/profile',
    label: 'Profile',
    icon: User,
    match: (p: string) => p.startsWith('/profile') || p.startsWith('/settings') || p.startsWith('/u/'),
  },
] as const;

export function AppleMusicTabBar() {
  const location = useLocation();
  const { activePlayer } = useAppState();
  const path = location.pathname;

  const activeValue = useMemo(() => {
    const hit = TABS.find((t) => t.match(path));
    return hit?.value ?? 'home';
  }, [path]);

  if (activePlayer || path.startsWith('/watch/')) {
    return null;
  }

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-3 z-50 mx-auto max-w-[440px] rounded-full bg-[#1c1c1e]/75 px-2 py-1.5 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_10px_30px_rgba(0,0,0,0.65)]"
    >
      <div className="relative flex w-full items-center">
        {TABS.map((tab) => {
          const active = tab.value === activeValue;
          const Icon = tab.icon;
          return (
            <motion.div
              key={tab.value}
              whileTap={{ scale: 0.93 }}
              className="relative flex-1"
            >
              <Link
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                className={`relative flex w-full flex-col items-center justify-center gap-0.5 rounded-full py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#0A84FF] ${
                  active ? 'text-white' : 'text-white/80 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="appleTvActivePill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full bg-[linear-gradient(135deg,rgba(56,189,248,0.28)_0%,rgba(129,140,248,0.24)_48%,rgba(244,114,182,0.2)_82%,rgba(255,255,255,0.14)_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),inset_0_-1px_0_rgba(255,255,255,0.08)]"
                  />
                )}
                <Icon className="relative z-10 h-6 w-6 stroke-[2]" aria-hidden="true" />
                <span className="relative z-10 text-[11px] font-semibold leading-none tracking-tight">
                  {tab.label}
                </span>
              </Link>
            </motion.div>
          );
        })}
      </div>
    </nav>
  );
}

export function TabBarSpacer() {
  const location = useLocation();
  const { activePlayer } = useAppState();
  if (activePlayer || location.pathname.startsWith('/watch/')) {
    return null;
  }
  return (
    <div
      aria-hidden
      className="w-full shrink-0"
      style={{ height: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}
    />
  );
}
