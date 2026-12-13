import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearCachedUserStorage,
  deriveDefaultDisplayName,
  hasAuthenticatedSession,
  isProtectedAppPath,
  isSettingsTabLockedForGuest,
  resolveInitialSettingsTab,
  USER_DATA_STORAGE_KEYS,
  validateAuthEmail,
  validateAuthPassword,
} from './authFlow';

describe('authFlow validation helpers', () => {
  it('validates and normalizes email addresses cleanly', () => {
    const ok = validateAuthEmail('  User@Example.COM ');
    assert.equal(ok.valid, true);
    assert.equal(ok.normalized, 'user@example.com');

    const bad = validateAuthEmail('not-an-email');
    assert.equal(bad.valid, false);
    assert.ok(bad.error);
  });

  it('enforces password length limits for login and signup', () => {
    assert.equal(validateAuthPassword('', 'login').valid, false);
    assert.equal(validateAuthPassword('short123', 'login').valid, true);
    assert.equal(validateAuthPassword('short123', 'signup').valid, false);
    assert.equal(validateAuthPassword('longenough10', 'signup').valid, true);
    assert.equal(validateAuthPassword('a'.repeat(129), 'signup').valid, false);
  });

  it('derives a safe fallback display name from email', () => {
    assert.equal(deriveDefaultDisplayName('sakura@example.com'), 'sakura');
    assert.equal(deriveDefaultDisplayName(''), 'Fuyu Member');
  });

  it('requires both valid token, signedIn flag, and verified user for session authentication', () => {
    assert.equal(
      hasAuthenticatedSession({ signedIn: true, hasToken: true, hasVerifiedUser: true }),
      true
    );
    assert.equal(
      hasAuthenticatedSession({ signedIn: true, hasToken: false, hasVerifiedUser: true }),
      false
    );
    assert.equal(
      hasAuthenticatedSession({ signedIn: false, hasToken: true, hasVerifiedUser: true }),
      false
    );
    assert.equal(
      hasAuthenticatedSession({ signedIn: true, hasToken: true, hasVerifiedUser: false }),
      false
    );
  });

  it('clearCachedUserStorage removes all auth tokens, library, history, favorites, recent searches, and profile keys while keeping device preferences', () => {
    const store = new Map<string, string>();
    for (const key of USER_DATA_STORAGE_KEYS) {
      store.set(key, 'cached-value');
    }
    store.set('anikura_settings_v1', '{"theme":"dark"}');

    clearCachedUserStorage({
      removeItem(key: string) {
        store.delete(key);
      },
    });

    for (const key of USER_DATA_STORAGE_KEYS) {
      assert.equal(store.has(key), false, `Expected ${key} to be cleared`);
    }
    assert.equal(store.get('anikura_settings_v1'), '{"theme":"dark"}');
  });

  it('identifies protected routes accurately while leaving /settings open for guest preferences', () => {
    assert.equal(isProtectedAppPath('/profile'), true);
    assert.equal(isProtectedAppPath('/profile/stats'), true);
    assert.equal(isProtectedAppPath('/library'), true);
    assert.equal(isProtectedAppPath('/library/lists'), true);
    assert.equal(isProtectedAppPath('/my'), true);

    assert.equal(isProtectedAppPath('/settings'), false);
    assert.equal(isProtectedAppPath('/settings?tab=appearance'), false);
    assert.equal(isProtectedAppPath('/'), false);
    assert.equal(isProtectedAppPath('/tv'), false);
    assert.equal(isProtectedAppPath('/movies'), false);
    assert.equal(isProtectedAppPath('/search'), false);
    assert.equal(isProtectedAppPath('/anime/123'), false);
    assert.equal(isProtectedAppPath('/u/hayase'), false);
  });

  it('defaults guest settings to appearance and locks only the account tab', () => {
    assert.equal(resolveInitialSettingsTab(null, false), 'appearance');
    assert.equal(resolveInitialSettingsTab('account', false), 'appearance');
    assert.equal(resolveInitialSettingsTab('playback', false), 'playback');
    assert.equal(resolveInitialSettingsTab('subtitles', false), 'subtitles');
    assert.equal(resolveInitialSettingsTab(null, true), 'account');
    assert.equal(resolveInitialSettingsTab('account', true), 'account');

    assert.equal(isSettingsTabLockedForGuest('account', false), true);
    assert.equal(isSettingsTabLockedForGuest('appearance', false), false);
    assert.equal(isSettingsTabLockedForGuest('playback', false), false);
    assert.equal(isSettingsTabLockedForGuest('subtitles', false), false);
    assert.equal(isSettingsTabLockedForGuest('account', true), false);
  });
});

