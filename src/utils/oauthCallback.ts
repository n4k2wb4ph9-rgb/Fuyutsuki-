const CALLBACK_QUERY_KEYS = new Set([
  'auth_code',
  'auth_token',
  'provider',
  'import_lists',
  'auth_error',
]);

export interface OAuthCallbackParams {
  authCode: string | null;
  authToken: string | null;
  hasAuthToken: boolean;
  provider: string | null;
  importLists: boolean;
  authError: string | null;
}

/** Read the temporary callback values before removing them from browser history. */
export function readOAuthCallbackParams(search: string): OAuthCallbackParams {
  const params = new URLSearchParams(search);
  return {
    authCode: params.get('auth_code'),
    authToken: params.get('auth_token'),
    hasAuthToken: params.has('auth_token'),
    provider: params.get('provider'),
    importLists: params.get('import_lists') === '1',
    authError: params.get('auth_error'),
  };
}

/** Remove short-lived auth callback values while preserving route query bytes and hash. */
export function cleanOAuthCallbackUrl(href: string): string {
  const clean = new URL(href, 'https://fuyutsuki.invalid');
  const search = clean.search;
  if (!search) return `${clean.pathname}${clean.hash}`;

  let removedCallbackParam = false;
  const remaining = search.slice(1).split('&').filter((part) => {
    if (!part) return false;
    const rawKey = part.split('=', 1)[0];
    let key = rawKey;
    try {
      key = decodeURIComponent(rawKey.replace(/\+/g, ' '));
    } catch {
      // Preserve malformed but otherwise internal query components verbatim.
    }
    if (CALLBACK_QUERY_KEYS.has(key)) {
      removedCallbackParam = true;
      return false;
    }
    return true;
  });

  const remainingSearch = removedCallbackParam
    ? remaining.length
      ? `?${remaining.join('&')}`
      : ''
    : search;
  return `${clean.pathname}${remainingSearch}${clean.hash}`;
}
