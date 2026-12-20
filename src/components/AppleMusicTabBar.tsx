import { NavLink, useLocation } from 'react-router-dom';
import {
  Home,
  LayoutGrid,
  Radio,
  Library,
  Search,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';

/**
 * Apple Music iOS–style floating liquid-glass tab bar (1-to-1 layout).
 * Home · New · Radio · Library · Search
 */
const TABS = [
  {
    to: '/',
    label: 'Home',
    icon: Home,
    match: (path: string) => path === '/' || path.startsWith('/anime'),
  },
  {
    to: '/discover',
    label: 'New',
    icon: LayoutGrid,
    match: (path: string) =>
      path.startsWith('/discover') ||
      path.startsWith('/browse') ||
      path.startsWith('/genre') ||
      path.startsWith('/movies') ||
      path.startsWith('/tv'),
  },
  {
    to: '/schedule',
    label: 'Radio',
    icon: Radio,
    match: (path: string) => path.startsWith('/schedule') || path.startsWith('/random'),
  },
  {
    to: '/my',
    label: 'Library',
    icon: Library,
    match: (path: string) =>
      path.startsWith('/my') ||
      path.startsWith('/library') ||
      path.startsWith('/profile') ||
      path.startsWith('/continue-watching'),
  },
  {
    to: '/search',
    label: 'Search',
    icon: Search,
    match: (path: string) => path.startsWith('/search'),
  },
] as const;

export function AppleMusicTabBar() {
  const location = useLocation();
  const { activePlayer } = useAppState();
  const path = location.pathname;

  if (activePlayer || path.startsWith('/watch/')) {
    return null;
  }

  return (
    <nav
      aria-label="Main"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-3 pb-[max(0.55rem,env(safe-area-inset-bottom))] pt-2"
    >
      <div
        className="pointer-events-auto flex w-full max-w-[420px] items-stretch justify-between gap-0.5 rounded-full px-1.5 py-1.5 liquid-glass-ios26-pill"
        style={{
          backgroundColor: 'rgba(40, 40, 44, 0.72)',
          border: '1px solid rgba(255, 255, 255, 0.18)',
          boxShadow:
            'inset 0 1px 0 rgba(255, 255, 255, 0.28), inset 0 -0.5px 0 rgba(0, 0, 0, 0.35), 0 10px 40px rgba(0, 0, 0, 0.55)',
        }}
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = tab.match(path);
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.to === '/'}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1 transition-transform active:scale-95 ${
                active ? 'text-[#0A84FF]' : 'text-white/55'
              }`}
            >
              <span
                className={`relative flex h-8 w-12 items-center justify-center rounded-full ${
                  active ? 'bg-[#0A84FF]/15' : ''
                }`}
              >
                <Icon
                  className="h-[22px] w-[22px]"
                  strokeWidth={active ? 2.25 : 1.75}
                  fill={active && tab.to === '/' ? 'currentColor' : 'none'}
                  aria-hidden
                />
              </span>
              <span
                className={`text-[10px] leading-none tracking-tight ${
                  active ? 'font-semibold text-[#0A84FF]' : 'font-medium text-white/55'
                }`}
              >
                {tab.label}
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
      style={{ height: 'calc(4.25rem + env(safe-area-inset-bottom, 0px))' }}
    />
  );
}
