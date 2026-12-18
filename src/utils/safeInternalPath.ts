const INTERNAL_BASE_URL = 'https://fuyutsuki.invalid';
const MAX_RETURN_PATH_LENGTH = 2048;
const OAUTH_CALLBACK_QUERY_KEYS = new Set([
  'auth_code',
  'auth_token',
  'auth_error',
  'import_lists',
  'provider',
]);

function stripOAuthCallbackQuery(search: string): string {
  if (!search) return search;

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
    if (OAUTH_CALLBACK_QUERY_KEYS.has(key)) {
      removedCallbackParam = true;
      return false;
    }
    return true;
  });

  return removedCallbackParam ? (remaining.length ? `?${remaining.join('&')}` : '') : search;
}

/**
 * Accept only a same-origin absolute path (not a full URL), and return a normalized
 * path/query/hash suitable for an OAuth callback redirect. This deliberately
 * rejects protocol-relative and backslash URLs, which URL parsers may reinterpret.
 */
export function sanitizeInternalReturnPath(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const candidate = value.trim();
  if (
    !candidate ||
    candidate.length > MAX_RETURN_PATH_LENGTH ||
    !candidate.startsWith('/') ||
    candidate.startsWith('//') ||
    candidate.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(candidate)
  ) {
    return null;
  }

  try {
    const parsed = new URL(candidate, INTERNAL_BASE_URL);
    if (parsed.origin !== INTERNAL_BASE_URL || parsed.username || parsed.password) {
      return null;
    }
    return `${parsed.pathname}${stripOAuthCallbackQuery(parsed.search)}${parsed.hash}`;
  } catch {
    return null;
  }
}
