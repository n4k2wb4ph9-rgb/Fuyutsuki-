export type AuthSheetStep = 'email' | 'password' | 'signup' | 'kitsu';

export interface EmailValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

export interface PasswordValidationResult {
  valid: boolean;
  error?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateAuthEmail(rawEmail: string): EmailValidationResult {
  const normalized = (rawEmail || '').trim().toLowerCase();
  if (!normalized || !EMAIL_PATTERN.test(normalized) || normalized.length > 200) {
    return {
      valid: false,
      normalized,
      error: 'Enter a valid email address.',
    };
  }
  return { valid: true, normalized };
}

export function validateAuthPassword(
  password: string,
  mode: 'login' | 'signup'
): PasswordValidationResult {
  if (!password) {
    return { valid: false, error: 'Enter your password to continue.' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Password must be 128 characters or fewer.' };
  }
  if (mode === 'signup' && password.length < 10) {
    return { valid: false, error: 'Password must be at least 10 characters.' };
  }
  return { valid: true };
}

export function deriveDefaultDisplayName(email: string): string {
  const clean = (email || '').trim();
  const local = clean.split('@')[0] || '';
  return local.slice(0, 60) || 'Anikura Member';
}
