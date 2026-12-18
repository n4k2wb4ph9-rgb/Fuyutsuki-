import { sanitizeInternalReturnPath } from './safeInternalPath';

export type OAuthInitiationProvider = 'google' | 'anilist' | 'mal';

const PROVIDER_START_PATH: Record<OAuthInitiationProvider, string> = {
  google: '/api/auth/google',
  anilist: '/api/auth/anilist',
  mal: '/api/auth/mal',
};

/** Build the same-origin provider entry URL with a sanitized internal return route. */
export function buildOAuthProviderStartUrl(
  provider: OAuthInitiationProvider,
  returnPath: unknown
): string {
  const safeReturnPath = sanitizeInternalReturnPath(returnPath) || '/';
  const params = new URLSearchParams({ return_to: safeReturnPath });
  return `${PROVIDER_START_PATH[provider]}?${params.toString()}`;
}
