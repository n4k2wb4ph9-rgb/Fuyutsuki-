import React from 'react';

export const LAZY_RELOAD_GUARD_KEY = 'fuyu_lazy_reload_attempted_v1';

const DYNAMIC_IMPORT_ERROR_RE =
  /importing a module script failed|failed to fetch dynamically imported module|error loading dynamically imported module|loading (?:css )?chunk \S+ failed/i;

/** Returns true when an error indicates a failed JS/CSS dynamic import or stale chunk. */
export function isDynamicImportError(error: unknown): boolean {
  if (!error) return false;
  const message =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === 'string'
        ? error
        : typeof (error as { message?: unknown }).message === 'string'
          ? String((error as { message: unknown }).message)
          : '';
  return DYNAMIC_IMPORT_ERROR_RE.test(message);
}

/** Clears the one-shot reload guard after the app boots or after a manual reload. */
export function clearLazyReloadGuard(storage?: Storage): void {
  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.sessionStorage : undefined);
    target?.removeItem(LAZY_RELOAD_GUARD_KEY);
  } catch {
    // Ignore storage errors (e.g. Safari private mode restrictions)
  }
}

export interface LoadWithRetryOptions {
  retryDelayMs?: number;
  storage?: Storage;
  reload?: () => void;
}

/**
 * Retries a failed dynamic import once, then triggers a single guarded page reload
 * if a stale module/chunk still fails to load (preventing reload loops).
 */
export async function loadWithRetry<T>(
  loader: () => Promise<T>,
  options: LoadWithRetryOptions = {},
): Promise<T> {
  const retryDelayMs = options.retryDelayMs ?? 250;
  try {
    return await loader();
  } catch (firstError) {
    if (!isDynamicImportError(firstError)) {
      throw firstError;
    }

    if (retryDelayMs > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, retryDelayMs));
    }

    try {
      return await loader();
    } catch (secondError) {
      if (isDynamicImportError(secondError)) {
        const storage =
          options.storage ?? (typeof window !== 'undefined' ? window.sessionStorage : undefined);
        const reload =
          options.reload ?? (typeof window !== 'undefined' ? () => window.location.reload() : undefined);
        try {
          if (storage && reload && !storage.getItem(LAZY_RELOAD_GUARD_KEY)) {
            storage.setItem(LAZY_RELOAD_GUARD_KEY, '1');
            reload();
            // Keep Suspense pending while the browser reloads cleanly instead of flashing ErrorBoundary.
            return await new Promise<T>(() => {});
          }
        } catch {
          // If sessionStorage is blocked, fall through to rethrow so ErrorBoundary can display recovery UI.
        }
      }
      throw secondError;
    }
  }
}

/** Drop-in replacement for React.lazy with transient retry and stale-chunk reload recovery. */
export function lazyWithRetry<T extends React.ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
): React.LazyExoticComponent<T> {
  return React.lazy(() => loadWithRetry(loader));
}
