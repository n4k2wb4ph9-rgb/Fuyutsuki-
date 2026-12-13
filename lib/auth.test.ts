import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fuyutsuki-auth-test-'));
process.env.AUTH_DATA_DIR = tempDir;
process.env.AUTH_ENCRYPTION_KEY = 'a'.repeat(64);
const auth = await import('./auth.ts');

test('OAuth exchange codes are browser-bound, short-lived one-use values', () => {
  const issued = auth.upsertOAuthUser({
    provider: 'test', externalId: `user-${Date.now()}`, name: 'Test User', accessToken: 'provider-secret-token',
  });
  assert.equal(issued.ok, true);
  if (!issued.ok) return;
  assert.equal(auth.getFullUserRecordFromToken(issued.token)?.oauthAccessToken, 'provider-secret-token');
  assert.equal(fs.readFileSync(path.join(tempDir, 'users.json'), 'utf8').includes(issued.token), false);
  const state = 'state-from-browser-cookie';
  const code = auth.issueOAuthExchangeCode(issued.user.id, state);
  assert.equal(auth.consumeOAuthExchangeCode(code, 'wrong-browser'), null);
  const exchangedToken = auth.consumeOAuthExchangeCode(code, state);
  assert.ok(exchangedToken);
  assert.equal(auth.getUserFromToken(exchangedToken)?.id, issued.user.id);
  assert.equal(auth.consumeOAuthExchangeCode(code, state), null);
});

test('password limits reject weak and oversized inputs before hashing', () => {
  const tooShort = auth.signupUser({ email: 'short@example.test', password: 'short123' });
  const tooLong = auth.signupUser({ email: 'oversized@example.test', password: 'x'.repeat(129) });
  assert.equal(tooShort.ok, false);
  assert.equal(tooLong.ok, false);
});

test('OAuth token persistence generates a private key file when AUTH_ENCRYPTION_KEY is missing', async () => {
  const savedKey = process.env.AUTH_ENCRYPTION_KEY;
  delete process.env.AUTH_ENCRYPTION_KEY;
  try {
    const result = auth.upsertOAuthUser({
      provider: 'test',
      externalId: 'generated-key-user',
      name: 'Generated Key',
      accessToken: 'generated-key-provider-token',
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;

    const keyPath = path.join(tempDir, '.oauth-encryption-key');
    const storedKey = fs.readFileSync(keyPath, 'utf8').trim();
    assert.match(storedKey, /^[\da-f]{64}$/i);
    assert.equal(fs.statSync(keyPath).mode & 0o077, 0);

    const restartedAuth = await import(`./auth.ts?key-reload=${Date.now()}`);
    assert.equal(
      restartedAuth.getFullUserRecordFromToken(result.token)?.oauthAccessToken,
      'generated-key-provider-token'
    );
    assert.equal(fs.readFileSync(path.join(tempDir, 'users.json'), 'utf8').includes('generated-key-provider-token'), false);
  } finally {
    if (savedKey !== undefined) process.env.AUTH_ENCRYPTION_KEY = savedKey;
  }
});

test('a short configured encryption key still fails closed', () => {
  const savedKey = process.env.AUTH_ENCRYPTION_KEY;
  process.env.AUTH_ENCRYPTION_KEY = 'too-short';
  try {
    const result = auth.upsertOAuthUser({
      provider: 'test', externalId: 'short-key-user', name: 'Short Key', accessToken: 'secret',
    });
    assert.equal(result.ok, false);
  } finally {
    if (savedKey !== undefined) process.env.AUTH_ENCRYPTION_KEY = savedKey;
    else delete process.env.AUTH_ENCRYPTION_KEY;
  }
});

test('auth data directory and file are created with restrictive permissions', () => {
  const storePath = path.join(tempDir, 'users.json');
  assert.ok(fs.existsSync(storePath));
  const stored = fs.readFileSync(storePath, 'utf8');
  assert.equal(stored.includes('provider-secret-token'), false);
  assert.equal(fs.statSync(tempDir).mode & 0o077, 0);
  assert.equal(fs.statSync(storePath).mode & 0o077, 0);
});

test.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));
