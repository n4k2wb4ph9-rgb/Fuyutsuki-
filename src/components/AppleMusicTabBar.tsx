import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { Home, Tv, Clapperboard, Library, User } from 'lucide-react';
import { GlassTabBar, GlassTabBarItem } from './opaline/glass-tab-bar';
import { useAppState } from '../context/AppStateContext';

const TABS = [
  {
    value: 'home',
    to: '/',
    label: 'Home',
    icon: <Home />,
    match: (p: string) => p === '/' || p.startsWith('/anime'),
  },
  {
    value: 'series',
    to: '/tv',
    label: 'Series',
    icon: <Tv />,
    match: (p: string) =>
      p.startsWith('/tv') || p.startsWith('/schedule') || p.startsWith('/discover'),
  },
  {
    value: 'movies',
    to: '/movies',
    label: 'Movies',
    icon: <Clapperboard />,
    match: (p: string) => p.startsWith('/movies'),
  },
  {
    value: 'library',
    to: '/my',
    label: 'Library',
    icon: <Library />,
    match: (p: string) =>
      p.startsWith('/my') || p.startsWith('/library') || p.startsWith('/continue-watching'),
  },
  {
    value: 'profile',
    to: '/profile',
    label: 'Profile',
    icon: <User />,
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
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 pb-[max(0.55rem,env(safe-area-inset-bottom))] pt-2">
      <div className="pointer-events-auto w-full max-w-[420px]">
        <GlassTabBar value={activeValue} className="w-full shadow-2xl">
          {TABS.map((tab) => (
            <GlassTabBarItem
              key={tab.value}
              value={tab.value}
              to={tab.to}
              label={tab.label}
              icon={tab.icon}
            />
          ))}
        </GlassTabBar>
      </div>
    </div>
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
