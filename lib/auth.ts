import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface AuthUserPublic {
  id: string;
  email: string;
  name: string;
  createdAt: number;
}

interface AuthUserRecord extends AuthUserPublic {
  passwordHash: string;
  salt: string;
}

interface SessionRecord {
  token: string;
  userId: string;
  createdAt: number;
  expiresAt: number;
}

interface AuthStore {
  users: AuthUserRecord[];
  sessions: SessionRecord[];
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.AUTH_DATA_DIR?.trim() || path.join(__dirname, '..', 'data');
const STORE_PATH = path.join(DATA_DIR, 'users.json');
const SESSION_DAYS = 30;
const MIN_PASSWORD = 6;

function ensureStore(): AuthStore {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch {
    // ignore
  }
  if (!fs.existsSync(STORE_PATH)) {
    const empty: AuthStore = { users: [], sessions: [] };
    fs.writeFileSync(STORE_PATH, JSON.stringify(empty, null, 2), 'utf8');
    return empty;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as AuthStore;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    };
  } catch {
    return { users: [], sessions: [] };
  }
}

function saveStore(store: AuthStore): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function publicUser(user: AuthUserRecord): AuthUserPublic {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt,
  };
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200;
}

function pruneSessions(store: AuthStore): void {
  const now = Date.now();
  store.sessions = store.sessions.filter((s) => s.expiresAt > now);
}

export function signupUser(input: {
  email: string;
  password: string;
  name?: string;
}): { ok: true; user: AuthUserPublic; token: string } | { ok: false; error: string } {
  const email = normalizeEmail(input.email || '');
  const password = input.password || '';
  const name = (input.name || '').trim() || email.split('@')[0] || 'User';

  if (!isValidEmail(email)) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  if (password.length < MIN_PASSWORD) {
    return { ok: false, error: `Password must be at least ${MIN_PASSWORD} characters.` };
  }
  if (name.length > 60) {
    return { ok: false, error: 'Display name is too long.' };
  }

  const store = ensureStore();
  if (store.users.some((u) => u.email === email)) {
    return { ok: false, error: 'An account with this email already exists.' };
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);
  const user: AuthUserRecord = {
    id: crypto.randomUUID(),
    email,
    name,
    passwordHash,
    salt,
    createdAt: Date.now(),
  };

  const token = crypto.randomBytes(32).toString('hex');
  const session: SessionRecord = {
    token,
    userId: user.id,
    createdAt: Date.now(),
    expiresAt: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  };

  store.users.push(user);
  pruneSessions(store);
  store.sessions.push(session);
  saveStore(store);

  return { ok: true, user: publicUser(user), token };
}

export function loginUser(input: {
  email: string;
  password: string;
}): { ok: true; user: AuthUserPublic; token: string } | { ok: false; error: string } {
  const email = normalizeEmail(input.email || '');
  const password = input.password || '';

  if (!isValidEmail(email) || !password) {
    return { ok: false, error: 'Email and password are required.' };
  }

  const store = ensureStore();
  const user = store.users.find((u) => u.email === email);
  if (!user) {
    return { ok: false, error: 'Invalid email or password.' };
  }

  const attempt = hashPassword(password, user.salt);
  const a = Buffer.from(attempt, 'hex');
  const b = Buffer.from(user.passwordHash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Invalid email or password.' };
  }

  const token = crypto.randomBytes(32).toString('hex');
  pruneSessions(store);
  store.sessions.push({
    token,
    userId: user.id,
    createdAt: Date.now(),
    expiresAt: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
  saveStore(store);

  return { ok: true, user: publicUser(user), token };
}

export function getUserFromToken(token?: string | null): AuthUserPublic | null {
  if (!token || typeof token !== 'string' || token.length < 16) return null;
  const store = ensureStore();
  pruneSessions(store);
  const session = store.sessions.find((s) => s.token === token);
  if (!session) return null;
  const user = store.users.find((u) => u.id === session.userId);
  if (!user) return null;
  saveStore(store);
  return publicUser(user);
}

export function logoutToken(token?: string | null): void {
  if (!token) return;
  const store = ensureStore();
  store.sessions = store.sessions.filter((s) => s.token !== token);
  saveStore(store);
}
