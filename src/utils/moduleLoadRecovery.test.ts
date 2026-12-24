import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAttemptRecoveryReload,
  isModuleLoadError,
  markRecoveryReloadAttempt,
  type StorageLike,
} from './moduleLoadRecovery';

function createMemoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

test('isModuleLoadError detects MIME mismatch and dynamic import failures', () => {
  assert.equal(
    isModuleLoadError(
      new TypeError(
        "'text/html' is not a valid JavaScript MIME type for module script 'https://example.com/src/hooks/useLongPress.ts'."
      )
    ),
    true
  );
  assert.equal(
    isModuleLoadError(
      new TypeError('Failed to fetch dynamically imported module: https://example.com/assets/Home.js')
    ),
    true
  );
  assert.equal(
    isModuleLoadError(new Error('Importing a module script failed.')),
    true
  );
  const chunkErr = new Error('Loading chunk 42 failed.');
  chunkErr.name = 'ChunkLoadError';
  assert.equal(isModuleLoadError(chunkErr), true);
});

test('isModuleLoadError ignores regular runtime component errors', () => {
  assert.equal(
    isModuleLoadError(new TypeError("Cannot read properties of undefined (reading 'title')")),
    false
  );
  assert.equal(isModuleLoadError(new ReferenceError('foo is not defined')), false);
  assert.equal(isModuleLoadError(null), false);
});

test('canAttemptRecoveryReload enforces cooldown window to prevent reload loops', () => {
  const storage = createMemoryStorage();
  const t0 = 1_700_000_000_000;

  assert.equal(canAttemptRecoveryReload(storage, t0, 15_000), true);
  markRecoveryReloadAttempt(storage, t0);

  // Immediately after attempt -> blocked
  assert.equal(canAttemptRecoveryReload(storage, t0 + 1_000, 15_000), false);
  assert.equal(canAttemptRecoveryReload(storage, t0 + 14_999, 15_000), false);

  // Past cooldown -> allowed again
  assert.equal(canAttemptRecoveryReload(storage, t0 + 15_000, 15_000), true);
});
