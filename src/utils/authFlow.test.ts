import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveDefaultDisplayName,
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
    assert.equal(deriveDefaultDisplayName(''), 'Anikura Member');
  });
});
