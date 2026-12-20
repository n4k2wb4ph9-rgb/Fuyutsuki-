import { useMemo } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, Tv, Clapperboard, Library, User } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';

const TABS = [
  {
    value: 'home',
    to: '/',
    label: 'Home',
    Icon: Home,
    match: (p: string) => p === '/' || p.startsWith('/anime'),
  },
  {
    value: 'series',
    to: '/tv',
    label: 'Series',
    Icon: Tv,
    match: (p: string) =>
      p.startsWith('/tv') || p.startsWith('/schedule') || p.startsWith('/discover'),
  },
  {
    value: 'movies',
    to: '/movies',
    label: 'Movies',
    Icon: Clapperboard,
    match: (p: string) => p.startsWith('/movies'),
  },
  {
    value: 'library',
    to: '/my',
    label: 'Library',
    Icon: Library,
    match: (p: string) =>
      p.startsWith('/my') ||
      p.startsWith('/library') ||
      p.startsWith('/continue-watching'),
  },
  {
    value: 'profile',
    to: '/profile',
    label: 'Profile',
    Icon: User,
    match: (p: string) =>
      p.startsWith('/profile') || p.startsWith('/settings') || p.startsWith('/u/'),
  },
] as const;

const ACTIVE = '#0A84FF';
const INACTIVE = '#FFFFFF';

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
      aria-label="Main"
      className="pointer-events-none fixed bottom-3 left-3 right-3 z-50 pb-[env(safe-area-inset-bottom,0px)]"
    >
      <div
        className="pointer-events-auto mx-auto grid h-16 max-h-16 w-full max-w-[420px] grid-cols-5 items-center overflow-hidden rounded-full bg-[#1c1c1e]/75 px-2 py-1.5 backdrop-blur-2xl"
        style={{
          boxShadow:
            'inset 0 1px 0 rgba(255,255,255,0.15), 0 10px 30px rgba(0,0,0,0.6)',
        }}
      >
        {TABS.map((tab) => {
          const active = tab.value === activeValue;
          const Icon = tab.Icon;
          return (
            <NavLink
              key={tab.value}
              to={tab.to}
              end={tab.to === '/'}
              aria-current={active ? 'page' : undefined}
              className="relative flex h-full min-w-0 items-center justify-center"
            >
              {active && (
                <motion.div
                  layoutId="appleMusicActivePill"
                  className="absolute inset-y-1 left-0.5 right-0.5 z-0 rounded-full bg-white/[0.08]"
                  style={{
                    boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.12)',
                  }}
                  transition={{
                    type: 'spring',
                    stiffness: 420,
                    damping: 34,
                    mass: 0.8,
                  }}
                />
              )}

              <span className="relative z-10 flex flex-col items-center justify-center px-1 py-1.5">
                <Icon
                  className="h-[24px] w-[24px]"
                  strokeWidth={2.5}
                  color={active ? ACTIVE : INACTIVE}
                  fill={active && tab.value === 'home' ? ACTIVE : 'none'}
                  aria-hidden
                />
                <span
                  className="mt-0.5 text-[11px] font-semibold tracking-[-0.01em]"
                  style={{ color: active ? ACTIVE : INACTIVE }}
                >
                  {tab.label}
                </span>
              </span>
            </NavLink>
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
      style={{ height: 'calc(5.25rem + env(safe-area-inset-bottom, 0px))' }}
    />
  );
}
