import React, { type ComponentType } from 'react';

const RECOVERY_STORAGE_KEY = 'fuyutsuki:module-reload-ts';
const DEFAULT_COOLDOWN_MS = 15_000;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function isModuleLoadError(error: unknown): boolean {
  if (!error) return false;
  const name = error instanceof Error ? error.name : '';
  const message =
    error instanceof Error
      ? `${name} ${error.message}`
      : typeof error === 'string'
        ? error
        : '';
  const normalized = message.toLowerCase();

  return (
    name === 'ChunkLoadError' ||
    normalized.includes('is not a valid javascript mime type') ||
    normalized.includes('failed to fetch dynamically imported module') ||
    normalized.includes('error loading dynamically imported module') ||
    normalized.includes('importing a module script failed') ||
    normalized.includes('loading chunk') ||
    normalized.includes('loading css chunk')
  );
}

export function canAttemptRecoveryReload(
  storage: StorageLike | null | undefined,
  now = Date.now(),
  cooldownMs = DEFAULT_COOLDOWN_MS
): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(RECOVERY_STORAGE_KEY);
    if (!raw) return true;
    const lastAttempt = Number(raw);
    if (!Number.isFinite(lastAttempt) || lastAttempt <= 0) return true;
    return now - lastAttempt >= cooldownMs;
  } catch {
    return false;
  }
}

export function markRecoveryReloadAttempt(
  storage: StorageLike | null | undefined,
  now = Date.now()
): void {
  if (!storage) return;
  try {
    storage.setItem(RECOVERY_STORAGE_KEY, String(now));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export async function clearModuleCachesBestEffort(): Promise<void> {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((r) => r.unregister()));
    } catch {
      // Ignore
    }
  }
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    } catch {
      // Ignore
    }
  }
}

export async function attemptModuleRecoveryReload(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  let storage: StorageLike | undefined;
  try {
    storage = window.sessionStorage;
  } catch {
    return false;
  }
  if (!canAttemptRecoveryReload(storage)) {
    return false;
  }
  markRecoveryReloadAttempt(storage);
  await clearModuleCachesBestEffort();
  window.location.reload();
  return true;
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  options?: {
    retryDelayMs?: number;
    onRecoverReload?: () => Promise<boolean>;
  }
): React.LazyExoticComponent<T> {
  const retryDelayMs = options?.retryDelayMs ?? 250;
  const onRecoverReload = options?.onRecoverReload ?? attemptModuleRecoveryReload;

  return React.lazy(async () => {
    try {
      return await importer();
    } catch (firstError) {
      if (!isModuleLoadError(firstError)) {
        throw firstError;
      }

      // Brief retry handles transient dev-server restart or proxy warm-up glitches.
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      try {
        return await importer();
      } catch (secondError) {
        if (isModuleLoadError(secondError)) {
          const triggered = await onRecoverReload();
          if (triggered) {
            // Keep Suspense fallback visible while the browser navigates/reloads.
            return await new Promise<{ default: T }>(() => {});
          }
        }
        throw secondError;
      }
    }
  });
}
