import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOAuthProviderStartUrl } from './oauthNavigation.ts';

test('OAuth providers share the sanitized return route through their own entry points', () => {
  for (const [provider, path] of [
    ['google', '/api/auth/google'],
    ['anilist', '/api/auth/anilist'],
    ['mal', '/api/auth/mal'],
  ] as const) {
    const result = new URL(buildOAuthProviderStartUrl(provider, '/anime/123?s=2&e=4#episodes'), 'https://fuyu.example');
    assert.equal(result.pathname, path);
    assert.equal(result.searchParams.get('return_to'), '/anime/123?s=2&e=4#episodes');
  }
});

test('OAuth provider entry points replace unsafe return targets with the app root', () => {
  const result = new URL(
    buildOAuthProviderStartUrl('google', 'https://attacker.example/steal'),
    'https://fuyu.example'
  );
  assert.equal(result.pathname, '/api/auth/google');
  assert.equal(result.searchParams.get('return_to'), '/');
});
