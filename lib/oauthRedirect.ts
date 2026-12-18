import { sanitizeInternalReturnPath } from '../src/utils/safeInternalPath.ts';

export interface OAuthSuccessRedirectOptions {
  authCode: string;
  provider: string;
  importLists?: boolean;
}

/** Build a frontend callback URL without ever allowing an external return target. */
export function buildOAuthCallbackRedirectUrl(
  frontendOrigin: string,
  returnPath: unknown,
  params: Record<string, string>
): string {
  const destination = new URL(
    sanitizeInternalReturnPath(returnPath) || '/',
    frontendOrigin
  );
  for (const [key, value] of Object.entries(params)) {
    destination.searchParams.set(key, value);
  }
  return destination.toString();
}

export function buildOAuthSuccessRedirectUrl(
  frontendOrigin: string,
  returnPath: unknown,
  options: OAuthSuccessRedirectOptions
): string {
  const params: Record<string, string> = {
    auth_code: options.authCode,
    provider: options.provider,
  };
  if (options.importLists) params.import_lists = '1';
  return buildOAuthCallbackRedirectUrl(frontendOrigin, returnPath, params);
}
