import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeInternalReturnPath } from './safeInternalPath.ts';

test('sanitizeInternalReturnPath preserves valid internal routes with query and hash', () => {
  assert.equal(sanitizeInternalReturnPath('/'), '/');
  assert.equal(
    sanitizeInternalReturnPath('/anime/123?season=2&episode=4#details'),
    '/anime/123?season=2&episode=4#details'
  );
  assert.equal(sanitizeInternalReturnPath('/search?q=Frieren%20Beyond'), '/search?q=Frieren%20Beyond');
  assert.equal(sanitizeInternalReturnPath('/./anime/123'), '/anime/123');
  assert.equal(
    sanitizeInternalReturnPath('/profile?tab=lists&auth_code=old&import_lists=1&provider=anilist#top'),
    '/profile?tab=lists#top'
  );
  assert.equal(
    sanitizeInternalReturnPath('/search?q=Frieren%20Beyond&%61uth_code=old&tab=lists'),
    '/search?q=Frieren%20Beyond&tab=lists'
  );
});

test('sanitizeInternalReturnPath rejects external, malformed, and non-path redirects', () => {
  for (const candidate of [
    'https://attacker.example/steal',
    '//attacker.example/steal',
    '///attacker.example/steal',
    '\\\\attacker.example\\steal',
    '/\\\\attacker.example/steal',
    'javascript:alert(1)',
    'anime/123',
    '',
    '   ',
    '/anime/123\nLocation: https://attacker.example',
  ]) {
    assert.equal(sanitizeInternalReturnPath(candidate), null, `expected rejection for ${JSON.stringify(candidate)}`);
  }
  assert.equal(sanitizeInternalReturnPath(null), null);
  assert.equal(sanitizeInternalReturnPath(['/', '/profile']), null);
  assert.equal(sanitizeInternalReturnPath(`/${'a'.repeat(2048)}`), null);
});
