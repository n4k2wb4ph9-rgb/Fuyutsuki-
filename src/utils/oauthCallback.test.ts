import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanOAuthCallbackUrl,
  readOAuthCallbackParams,
} from './oauthCallback.ts';

test('reads one-time OAuth code and AniList/MAL list-import intent', () => {
  for (const provider of ['anilist', 'mal']) {
    const callback = readOAuthCallbackParams(
      `?tab=lists&auth_code=temporary-code&provider=${provider}&import_lists=1`
    );
    assert.equal(callback.authCode, 'temporary-code');
    assert.equal(callback.provider, provider);
    assert.equal(callback.importLists, true);
  }
});

test('cleans callback parameters while preserving route query, unrelated values, and hash', () => {
  assert.equal(
    cleanOAuthCallbackUrl(
      'https://fuyu.example/profile?q=Frieren%20Beyond&tab=lists&auth_code=temporary-code&provider=anilist&import_lists=1&auth_error=old&filter=watching#favorites'
    ),
    '/profile?q=Frieren%20Beyond&tab=lists&filter=watching#favorites'
  );
});

test('reads failure and legacy token callbacks without enabling list import by default', () => {
  const callback = readOAuthCallbackParams(
    '?auth_error=Access%20denied&auth_token=legacy-token&provider=google'
  );
  assert.equal(callback.authCode, null);
  assert.equal(callback.authToken, 'legacy-token');
  assert.equal(callback.hasAuthToken, true);
  assert.equal(callback.provider, 'google');
  assert.equal(callback.importLists, false);
  assert.equal(callback.authError, 'Access denied');
});
