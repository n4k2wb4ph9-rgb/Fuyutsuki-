import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface AuthUserPublic {
  id: string;
  email: string;
  name: string;
  createdAt: number;
  provider?: string;
  externalId?: string;
}

interface AuthUserRecord extends AuthUserPublic {
  passwordHash?: string;
  salt?: string;
  oauthAccessToken?: string;
  oauthProvider?: string;
}

interface SessionRecord {
  token: string;
  userId: string;
  createdAt: number;
  expiresAt: number;
}

interface OAuthExchangeRecord {
  code: string;
  userId: string;
  state: string;
  expiresAt: number;
}

interface AuthStore {
  users: AuthUserRecord[];
  sessions: SessionRecord[];
  oauthExchanges?: OAuthExchangeRecord[];
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.AUTH_DATA_DIR?.trim() || path.join(__dirname, '..', 'data');
const STORE_PATH = path.join(DATA_DIR, 'users.json');
const SESSION_DAYS = 30;
const MIN_PASSWORD = 10;

const OAUTH_ENCRYPTION_KEY_PATH = path.join(DATA_DIR, '.oauth-encryption-key');
let cachedFileEncryptionKey: Buffer | null | undefined;

function readOAuthEncryptionKeyFile(): Buffer | null {
  try {
    const info = fs.lstatSync(OAUTH_ENCRYPTION_KEY_PATH);
    if (!info.isFile() || info.isSymbolicLink()) return null;
    fs.chmodSync(OAUTH_ENCRYPTION_KEY_PATH, 0o600);
    const secret = fs.readFileSync(OAUTH_ENCRYPTION_KEY_PATH, 'utf8').trim();
    if (!/^[\da-f]{64}$/i.test(secret)) return null;
    return Buffer.from(secret, 'hex');
  } catch {
    return null;
  }
}

function createOrReadOAuthEncryptionKeyFile(): Buffer | null {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    fs.chmodSync(DATA_DIR, 0o700);

    const existingKey = readOAuthEncryptionKeyFile();
    if (existingKey) return existingKey;

    const generatedSecret = crypto.randomBytes(32).toString('hex');
    try {
      fs.writeFileSync(OAUTH_ENCRYPTION_KEY_PATH, `${generatedSecret}\n`, {
        encoding: 'utf8',
        flag: 'wx',
        mode: 0o600,
      });
    } catch (error) {
      // Another process may have created the key at the same time. Never overwrite it.
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') return null;
    }

    const key = readOAuthEncryptionKeyFile();
    if (key) {
      console.warn('[auth] AUTH_ENCRYPTION_KEY is unset; using a private key in AUTH_DATA_DIR. Keep AUTH_DATA_DIR persistent to preserve OAuth connections across deploys.');
    }
    return key;
  } catch {
    return null;
  }
}

function getOAuthEncryptionKey(): Buffer | null {
  const secret = process.env.AUTH_ENCRYPTION_KEY?.trim();
  if (secret) {
    if (Buffer.byteLength(secret) < 32) return null;
    return crypto.createHash('sha256').update(secret).digest();
  }

  if (cachedFileEncryptionKey !== undefined) return cachedFileEncryptionKey;
  cachedFileEncryptionKey = createOrReadOAuthEncryptionKeyFile();
  return cachedFileEncryptionKey;
}

function encryptOAuthToken(token: string): string | null {
  const key = getOAuthEncryptionKey();
  if (!key) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return `enc:v1:${iv.toString('base64url')}:${cipher.getAuthTag().toString('base64url')}:${ciphertext.toString('base64url')}`;
}

function decryptOAuthToken(stored: string): string | null {
  if (!stored.startsWith('enc:v1:')) return stored; // legacy record; re-encrypted on next provider login
  const key = getOAuthEncryptionKey();
  if (!key) return null;
  try {
    const [, , ivText, tagText, ciphertextText] = stored.split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivText, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextText, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return null;
  }
}

function ensureStore(): AuthStore {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    fs.chmodSync(DATA_DIR, 0o700);
    if (fs.existsSync(STORE_PATH)) fs.chmodSync(STORE_PATH, 0o600);
  } catch {
    // ignore
  }
  if (!fs.existsSync(STORE_PATH)) {
    const empty: AuthStore = { users: [], sessions: [], oauthExchanges: [] };
    fs.writeFileSync(STORE_PATH, JSON.stringify(empty, null, 2), { encoding: 'utf8', mode: 0o600 });
    return empty;
  }
  const raw = fs.readFileSync(STORE_PATH, 'utf8');
  let parsed: AuthStore;
  try {
    parsed = JSON.parse(raw) as AuthStore;
  } catch {
    // Do not treat a damaged store as empty; a later signup would overwrite it.
    throw new Error(`Auth store is unreadable at ${STORE_PATH}; preserve the file and restore a backup.`);
  }
  const store: AuthStore = {
    users: Array.isArray(parsed.users) ? parsed.users : [],
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    oauthExchanges: Array.isArray(parsed.oauthExchanges) ? parsed.oauthExchanges : [],
  };
  let migrated = false;
  for (const session of store.sessions) {
    if (!session.token.startsWith('sha256:')) {
      session.token = hashSessionToken(session.token);
      migrated = true;
    }
  }
  if (getOAuthEncryptionKey()) {
    for (const user of store.users) {
      if (user.oauthAccessToken && !user.oauthAccessToken.startsWith('enc:v1:')) {
        user.oauthAccessToken = encryptOAuthToken(user.oauthAccessToken) || user.oauthAccessToken;
        migrated = true;
      }
    }
  }
  if (migrated) saveStore(store);
  return store;
}

function saveStore(store: AuthStore): void {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const temporaryPath = `${STORE_PATH}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(temporaryPath, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(temporaryPath, STORE_PATH);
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
    provider: user.provider || user.oauthProvider,
    externalId: user.externalId,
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

function hashSessionToken(token: string): string {
  return `sha256:${crypto.createHash('sha256').update(token).digest('hex')}`;
}

function createSession(store: AuthStore, userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  pruneSessions(store);
  store.sessions.push({
    token: hashSessionToken(token),
    userId,
    createdAt: Date.now(),
    expiresAt: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
  return token;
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
  if (password.length > 128) {
    return { ok: false, error: 'Password must be 128 characters or fewer.' };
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
    provider: 'email',
    createdAt: Date.now(),
  };

  const token = createSession(store, user.id);
  store.users.push(user);
  saveStore(store);

  return { ok: true, user: publicUser(user), token };
}

export function loginUser(input: {
  email: string;
  password: string;
}): { ok: true; user: AuthUserPublic; token: string } | { ok: false; error: string } {
  const email = normalizeEmail(input.email || '');
  const password = input.password || '';

  if (!isValidEmail(email) || !password || password.length > 128) {
    return { ok: false, error: 'Email and password are required.' };
  }

  const store = ensureStore();
  const user = store.users.find((u) => u.email === email);
  if (!user || !user.passwordHash || !user.salt) {
    return { ok: false, error: 'Invalid email or password.' };
  }

  const attempt = hashPassword(password, user.salt);
  const a = Buffer.from(attempt, 'hex');
  const b = Buffer.from(user.passwordHash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Invalid email or password.' };
  }

  const token = createSession(store, user.id);
  saveStore(store);

  return { ok: true, user: publicUser(user), token };
}

export function getUserFromToken(token?: string | null): AuthUserPublic | null {
  if (!token || typeof token !== 'string' || token.length < 16) return null;
  const store = ensureStore();
  pruneSessions(store);
  const tokenHash = hashSessionToken(token);
  const session = store.sessions.find((s) => s.token === tokenHash || s.token === token);
  if (!session) return null;
  const user = store.users.find((u) => u.id === session.userId);
  if (!user) return null;
  saveStore(store);
  return publicUser(user);
}

export function logoutToken(token?: string | null): void {
  if (!token) return;
  const store = ensureStore();
  const tokenHash = hashSessionToken(token);
  store.sessions = store.sessions.filter((s) => s.token !== tokenHash && s.token !== token);
  saveStore(store);
}

export function upsertOAuthUser(input: {
  provider: string;
  externalId: string;
  name: string;
  accessToken?: string;
}): { ok: true; user: AuthUserPublic; token: string } | { ok: false; error: string } {
  const provider = (input.provider || '').trim().toLowerCase();
  const externalId = String(input.externalId || '').trim();
  const name = (input.name || '').trim().slice(0, 60) || `${provider} User`;
  if (!provider || !externalId) {
    return { ok: false, error: 'Missing OAuth identity.' };
  }
  const encryptedAccessToken = input.accessToken ? encryptOAuthToken(input.accessToken) ?? undefined : undefined;
  if (input.accessToken && !encryptedAccessToken) {
    return { ok: false, error: 'Could not securely persist the OAuth token. Set AUTH_ENCRYPTION_KEY to a 32+ character value or make AUTH_DATA_DIR writable.' };
  }

  const store = ensureStore();
  let user = store.users.find(
    (u) =>
      (u.oauthProvider === provider || u.provider === provider) &&
      u.externalId === externalId
  );

  if (!user) {
    const email = `${provider}_${externalId}@oauth.local`;
    user = {
      id: crypto.randomUUID(),
      email,
      name,
      provider,
      oauthProvider: provider,
      externalId,
      oauthAccessToken: encryptedAccessToken,
      createdAt: Date.now(),
    };
    store.users.push(user);
  } else {
    user.name = name || user.name;
    user.provider = provider;
    user.oauthProvider = provider;
    if (encryptedAccessToken) user.oauthAccessToken = encryptedAccessToken;
  }

  if (!user) return { ok: false, error: 'Could not persist OAuth identity.' };
  const token = createSession(store, user.id);
  saveStore(store);
  return { ok: true, user: publicUser(user), token };
}

export function getOAuthAccessTokenForUser(userId: string): string | null {
  const store = ensureStore();
  const user = store.users.find((u) => u.id === userId);
  return user?.oauthAccessToken ? decryptOAuthToken(user.oauthAccessToken) : null;
}

export function getFullUserRecordFromToken(
  token?: string | null
): AuthUserRecord | null {
  if (!token || typeof token !== 'string' || token.length < 16) return null;
  const store = ensureStore();
  pruneSessions(store);
  const tokenHash = hashSessionToken(token);
  const session = store.sessions.find((s) => s.token === tokenHash || s.token === token);
  if (!session) return null;
  const user = store.users.find((u) => u.id === session.userId);
  if (!user) return null;
  return {
    ...user,
    oauthAccessToken: user.oauthAccessToken ? decryptOAuthToken(user.oauthAccessToken) || undefined : undefined,
  };
}

/** Issue a short-lived, browser-bound exchange code instead of putting a bearer
 * session token in an OAuth redirect URL. The code is one-use and expires quickly. */
export function issueOAuthExchangeCode(userId: string, state: string): string {
  const store = ensureStore();
  const now = Date.now();
  store.oauthExchanges = (store.oauthExchanges || []).filter((entry) => entry.expiresAt > now);
  const code = crypto.randomBytes(32).toString('base64url');
  store.oauthExchanges.push({ code, userId, state, expiresAt: now + 2 * 60 * 1000 });
  saveStore(store);
  return code;
}

export function consumeOAuthExchangeCode(code: string, state: string): string | null {
  if (!code || !state) return null;
  const store = ensureStore();
  const now = Date.now();
  const exchanges = (store.oauthExchanges || []).filter((entry) => entry.expiresAt > now);
  const index = exchanges.findIndex((entry) => entry.code === code && entry.state === state);
  if (index < 0) {
    store.oauthExchanges = exchanges;
    saveStore(store);
    return null;
  }
  const [exchange] = exchanges.splice(index, 1);
  store.oauthExchanges = exchanges;
  const userExists = store.users.some((user) => user.id === exchange.userId);
  if (!userExists) { saveStore(store); return null; }
  const token = createSession(store, exchange.userId);
  saveStore(store);
  return token;
}
