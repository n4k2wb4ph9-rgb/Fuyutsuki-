import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOAuthCallbackRedirectUrl,
  buildOAuthSuccessRedirectUrl,
} from './oauthRedirect.ts';

const frontendOrigin = 'https://fuyu.example';

test('OAuth success callback preserves an internal return route and list-import intent', () => {
  const result = new URL(
    buildOAuthSuccessRedirectUrl(frontendOrigin, '/library/series?studio=Kyoto#list', {
      authCode: 'one-time-code',
      provider: 'anilist',
      importLists: true,
    })
  );

  assert.equal(result.origin, frontendOrigin);
  assert.equal(result.pathname, '/library/series');
  assert.equal(result.searchParams.get('studio'), 'Kyoto');
  assert.equal(result.searchParams.get('auth_code'), 'one-time-code');
  assert.equal(result.searchParams.get('provider'), 'anilist');
  assert.equal(result.searchParams.get('import_lists'), '1');
  assert.equal(result.hash, '#list');
});

test('OAuth callback redirects fall back to the frontend root for unsafe return targets', () => {
  const result = new URL(
    buildOAuthCallbackRedirectUrl(frontendOrigin, '//attacker.example/steal', {
      auth_error: 'Sign-in was denied.',
    })
  );

  assert.equal(result.origin, frontendOrigin);
  assert.equal(result.pathname, '/');
  assert.equal(result.searchParams.get('auth_error'), 'Sign-in was denied.');
});

test('AniList and MyAnimeList callbacks carry list-import intent', () => {
  for (const provider of ['anilist', 'mal']) {
    const result = new URL(
      buildOAuthSuccessRedirectUrl(frontendOrigin, '/library', {
        authCode: 'one-time-code',
        provider,
        importLists: true,
      })
    );
    assert.equal(result.searchParams.get('provider'), provider);
    assert.equal(result.searchParams.get('import_lists'), '1');
  }
});

test('Google and Apple success callbacks omit list import when unsupported', () => {
  for (const provider of ['google', 'apple']) {
    const result = new URL(
      buildOAuthSuccessRedirectUrl(frontendOrigin, '/profile', {
        authCode: 'one-time-code',
        provider,
      })
    );

    assert.equal(result.pathname, '/profile');
    assert.equal(result.searchParams.get('auth_code'), 'one-time-code');
    assert.equal(result.searchParams.get('provider'), provider);
    assert.equal(result.searchParams.has('import_lists'), false);
  }
});
