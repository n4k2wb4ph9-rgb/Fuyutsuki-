import type { SettingsTab } from './settingsData';

export type AuthSheetStep = 'email' | 'password' | 'signup' | 'kitsu';

export interface EmailValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

export interface PasswordValidationResult {
  valid: boolean;
  error?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateAuthEmail(rawEmail: string): EmailValidationResult {
  const normalized = (rawEmail || '').trim().toLowerCase();
  if (!normalized || !EMAIL_PATTERN.test(normalized) || normalized.length > 200) {
    return {
      valid: false,
      normalized,
      error: 'Enter a valid email address.',
    };
  }
  return { valid: true, normalized };
}

export function validateAuthPassword(
  password: string,
  mode: 'login' | 'signup'
): PasswordValidationResult {
  if (!password) {
    return { valid: false, error: 'Enter your password to continue.' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Password must be 128 characters or fewer.' };
  }
  if (mode === 'signup' && password.length < 10) {
    return { valid: false, error: 'Password must be at least 10 characters.' };
  }
  return { valid: true };
}

export function deriveDefaultDisplayName(email: string): string {
  const clean = (email || '').trim();
  const local = clean.split('@')[0] || '';
  return local.slice(0, 60) || 'Fuyu Member';
}

export const USER_DATA_STORAGE_KEYS: readonly string[] = [
  'fuyutsuki_auth_token_v1',
  'appletv_anime_library_v2',
  'appletv_anime_watched_v2',
  'anikura_watch_status_v1',
  'anikura_favorites_v1',
  'anikura_following_v1',
  'anikura_history_v1',
  'anikura_recent_searches_v1',
  'anikura_profile_v1',
  'anikura_linked_accounts_v1',
  'anikura_profile_avatar_v1',
  'anikura_active_profile_palette_v1',
  'anikura_custom_lists_v1',
  'anikura_downloaded_ids_v1',
  'continueWatching',
  'recentSearches',
  'favorites',
  'libraryIds',
  'anilist_token',
  'anilist_access_token',
  'mal_token',
  'mal_access_token',
  'kitsu_token',
  'kitsu_access_token',
  'google_user_name',
] as const;

export interface StorageLike {
  removeItem(key: string): void;
}

export function clearCachedUserStorage(storage?: StorageLike | null): void {
  const target =
    storage ??
    (typeof window !== 'undefined' && window.localStorage
      ? window.localStorage
      : null);
  if (!target) return;
  for (const key of USER_DATA_STORAGE_KEYS) {
    try {
      target.removeItem(key);
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
  }
}

export function hasAuthenticatedSession(params: {
  signedIn?: boolean;
  hasToken: boolean;
  hasVerifiedUser?: boolean;
}): boolean {
  return Boolean(
    params.hasToken &&
      params.signedIn &&
      (params.hasVerifiedUser ?? true)
  );
}

const PROTECTED_PATH_PREFIXES = ['/profile', '/library', '/my'] as const;

export function isProtectedAppPath(pathname: string): boolean {
  const clean = (pathname || '').trim().split('?')[0].split('#')[0];
  return PROTECTED_PATH_PREFIXES.some(
    (prefix) => clean === prefix || clean.startsWith(`${prefix}/`)
  );
}

const VALID_SETTINGS_TABS: readonly SettingsTab[] = [
  'account',
  'appearance',
  'playback',
  'subtitles',
  'preferences',
];

export function isSettingsTabLockedForGuest(
  tab: SettingsTab,
  isAuthenticated: boolean
): boolean {
  return !isAuthenticated && tab === 'account';
}

export function resolveInitialSettingsTab(
  requestedTab: string | null | undefined,
  isAuthenticated: boolean
): SettingsTab {
  if (
    requestedTab &&
    VALID_SETTINGS_TABS.includes(requestedTab as SettingsTab)
  ) {
    const tab = requestedTab as SettingsTab;
    if (!isAuthenticated && tab === 'account') {
      return 'appearance';
    }
    return tab;
  }
  return isAuthenticated ? 'account' : 'appearance';
}

