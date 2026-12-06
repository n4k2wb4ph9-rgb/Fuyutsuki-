import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Loads environment variables from `.env` and `.env.local` (Next.js convention)
 * before server modules read configuration. `.env.local` overrides `.env` when present.
 */
export function loadServerEnv(cwd = process.cwd()): void {
  const envPath = path.resolve(cwd, '.env');
  const envLocalPath = path.resolve(cwd, '.env.local');

  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
  if (fs.existsSync(envLocalPath)) {
    dotenv.config({ path: envLocalPath, override: true });
  }
}

loadServerEnv();
