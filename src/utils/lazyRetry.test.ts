import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearLazyReloadGuard,
  isDynamicImportError,
  LAZY_RELOAD_GUARD_KEY,
  loadWithRetry,
} from './lazyRetry';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => {
      map.delete(key);
    },
    setItem: (key, value) => {
      map.set(key, String(value));
    },
  };
}

describe('lazyRetry', () => {
  it('detects dynamic import errors across Safari, Chrome, and Firefox messages', () => {
    assert.equal(isDynamicImportError(new TypeError('Importing a module script failed.')), true);
    assert.equal(
      isDynamicImportError(new Error('Failed to fetch dynamically imported module: https://app/x.js')),
      true,
    );
    assert.equal(
      isDynamicImportError(new Error('error loading dynamically imported module')),
      true,
    );
    assert.equal(isDynamicImportError(new Error('Loading chunk 42 failed.')), true);
    assert.equal(isDynamicImportError(new Error('Cannot read properties of undefined')), false);
  });

  it('retries once and succeeds on transient module load errors', async () => {
    let calls = 0;
    const result = await loadWithRetry(
      async () => {
        calls += 1;
        if (calls === 1) throw new TypeError('Importing a module script failed.');
        return { default: 'RecoveredComponent' };
      },
      { retryDelayMs: 0, storage: createMemoryStorage(), reload: () => {} },
    );
    assert.equal(calls, 2);
    assert.deepEqual(result, { default: 'RecoveredComponent' });
  });

  it('does not retry unrelated runtime errors', async () => {
    let calls = 0;
    await assert.rejects(
      () =>
        loadWithRetry(
          async () => {
            calls += 1;
            throw new Error('Syntax bug inside component');
          },
          { retryDelayMs: 0, storage: createMemoryStorage(), reload: () => {} },
        ),
      /Syntax bug inside component/,
    );
    assert.equal(calls, 1);
  });

  it('reloads once on persistent module errors and avoids reload loops', async () => {
    const storage = createMemoryStorage();
    let reloadCount = 0;
    storage.setItem(LAZY_RELOAD_GUARD_KEY, '1');

    // When guard is already set, rethrows cleanly instead of reloading again.
    await assert.rejects(
      () =>
        loadWithRetry(
          async () => {
            throw new TypeError('Importing a module script failed.');
          },
          {
            retryDelayMs: 0,
            storage,
            reload: () => {
              reloadCount += 1;
            },
          },
        ),
      /Importing a module script failed/,
    );
    assert.equal(reloadCount, 0);

    // Clearing the guard allows recovery reload again.
    clearLazyReloadGuard(storage);
    assert.equal(storage.getItem(LAZY_RELOAD_GUARD_KEY), null);
  });
});
