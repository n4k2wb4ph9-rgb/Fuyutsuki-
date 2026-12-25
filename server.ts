import './lib/loadEnv.ts';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import { fileURLToPath } from 'node:url';
import { sanitizeInternalReturnPath } from './src/utils/safeInternalPath.ts';
import {
  buildOAuthCallbackRedirectUrl,
  buildOAuthSuccessRedirectUrl,
} from './lib/oauthRedirect.ts';
import { fetchAioMeta } from './lib/aioMetadata.ts';
import { getTmdbHealth, resolveTmdbHero, resolveTmdbThumbnails } from './lib/tmdbBackground.ts';
import {
  fetchMovieArtwork,
  fetchSeasonArtwork,
  resolveTmdbTarget,
} from './lib/tmdbArtworkService.ts';
import {
  getProviderStatuses,
  isWebtorConfigured,
  resolveStream,
  runProviderDiagnostics,
  StreamResolutionError,
  warmupProviders,
  type StreamProviderId,
  type StreamResult,
} from './lib/stream-providers/index.ts';
import {
  signupUser,
  loginUser,
  getUserFromToken,
  logoutToken,
  upsertOAuthUser,
  getFullUserRecordFromToken,
  issueOAuthExchangeCode,
  consumeOAuthExchangeCode,
} from './lib/auth.ts';
import {
  buildAniListAuthorizeUrl,
  exchangeAniListCode,
  fetchAniListViewer,
  fetchAniListMediaList,
  getAniListConfig,
  type AniListMediaEntry,
  type AniListMediaStatus,
  signOAuthState,
  verifyOAuthState,
} from './lib/anilistOAuth.ts';
import {
  getMalConfig,
  createMalPkce,
  signMalState,
  verifyMalState,
  buildMalAuthorizeUrl,
  exchangeMalCode,
  fetchMalUser,
  fetchMalAnimeList,
  mapMalStatus,
} from './lib/malOAuth.ts';
import {
  getGoogleConfig,
  signGoogleState,
  verifyGoogleState,
  buildGoogleAuthorizeUrl,
  exchangeGoogleCode,
  fetchGoogleUser,
} from './lib/googleOAuth.ts';
import {
  loginKitsuPassword,
  fetchKitsuUser,
  fetchKitsuLibrary,
  mapKitsuStatus,
} from './lib/kitsuOAuth.ts';
import {
  getAppleConfig,
  signAppleState,
  verifyAppleState,
  buildAppleAuthorizeUrl,
  exchangeAppleCode,
  parseAppleIdToken,
} from './lib/appleOAuth.ts';
import {
  CORS_HEADERS,
  buildSubtitleProxyUrl,
  buildUnifiedProxyUrl,
  buildUpstreamHeaders,
  classifyProxyResponseKind,
  fetchPublicUpstream,
  inferSegmentContentType,
  readResponseBytesLimited,
  readResponseTextLimited,
  isLocalProxyEnabled,
  playlistCache,
  rewriteM3u8Playlist,
  shouldUseLocalProxy,
  validateUpstreamUrl,
} from './lib/stream/proxyUtils.ts';
import { ImgProxyError, fetchAllowlistedImage } from './lib/imgProxy.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parsePositiveInt(raw: unknown): number | undefined {
  if (typeof raw !== 'string' || !/^\d{1,10}$/.test(raw.trim())) {
    return undefined;
  }
  const num = Number(raw.trim());
  return Number.isSafeInteger(num) && num > 0 ? num : undefined;
}

function parseBoundedText(raw: unknown, maxLength = 200): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLength) return undefined;
  return trimmed;
}

function oauthCookieName(provider: string): string {
  return `fuyu_oauth_${provider}_state`;
}

function oauthReturnCookieName(provider: string): string {
  return `fuyu_oauth_${provider}_return_to`;
}

function getCookie(req: Request, name: string): string | null {
  const cookieHeader = req.headers.cookie || '';
  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    try { return decodeURIComponent(part.slice(separator + 1).trim()); } catch { return null; }
  }
  return null;
}

function setOAuthStateCookie(res: Response, provider: string, state: string): void {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.append('Set-Cookie', `${oauthCookieName(provider)}=${encodeURIComponent(state)}; Path=/api/auth; Max-Age=900; HttpOnly; SameSite=Lax${secure}`);
}

function clearOAuthStateCookie(res: Response, provider: string): void {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.append('Set-Cookie', `${oauthCookieName(provider)}=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Lax${secure}`);
}

function stateCookieMatches(req: Request, provider: string, state: string): boolean {
  const cookieState = getCookie(req, oauthCookieName(provider));
  return Boolean(cookieState && state && cookieState === state);
}

function setOAuthReturnPathCookie(res: Response, provider: string, returnPath: string): void {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  const encoded = Buffer.from(returnPath, 'utf8').toString('base64url');
  res.append('Set-Cookie', `${oauthReturnCookieName(provider)}=${encoded}; Path=/api/auth; Max-Age=900; HttpOnly; SameSite=Lax${secure}`);
}

function getOAuthReturnPath(req: Request, provider: string): string {
  const encoded = getCookie(req, oauthReturnCookieName(provider));
  if (!encoded || !/^[A-Za-z0-9_-]+$/.test(encoded)) return '/';
  const decoded = Buffer.from(encoded, 'base64url').toString('utf8');
  return sanitizeInternalReturnPath(decoded) || '/';
}

function clearOAuthReturnPathCookie(res: Response, provider: string): void {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.append('Set-Cookie', `${oauthReturnCookieName(provider)}=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Lax${secure}`);
}

function createApiRateLimiter() {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  let requests = 0;
  return (req: Request, res: Response, next: () => void) => {
    const path = req.path;
    const group = path.startsWith('/auth/') ? 'auth'
      : path === '/proxy' || path === '/img' || path.endsWith('/proxy') || path.includes('/segment') || path.includes('/playlist') ? 'proxy'
      : path === '/stream' || path.startsWith('/stream/') ? 'stream'
      : 'api';
    const policy = group === 'auth' ? { limit: 20, windowMs: 60_000 }
      : group === 'proxy' ? { limit: 120, windowMs: 60_000 }
      : group === 'stream' ? { limit: 30, windowMs: 60_000 }
      : { limit: 180, windowMs: 60_000 };
    const key = `${group}:${req.ip || req.socket.remoteAddress || 'unknown'}`;
    const now = Date.now();
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + policy.windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    requests += 1;
    if ((requests & 511) === 0) {
      for (const [entryKey, entry] of buckets) if (entry.resetAt <= now) buckets.delete(entryKey);
    }
    res.setHeader('RateLimit-Limit', String(policy.limit));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, policy.limit - bucket.count)));
    if (bucket.count > policy.limit) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
      res.status(429).json({ ok: false, error: 'Too many requests. Please try again shortly.' });
      return;
    }
    next();
  };
}

async function createServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';
  if (isProd && !process.env.AUTH_DATA_DIR?.trim()) {
    console.warn('[auth] AUTH_DATA_DIR is unset; account data and the generated OAuth encryption key will use the app filesystem and may not survive redeploys. Configure a persistent private disk.');
  }

  app.disable('x-powered-by');
  // The production host sits behind one trusted reverse proxy; this is needed for
  // per-client rate limits to key on the real client IP rather than the proxy.
  app.set('trust proxy', 1);
  app.use((_req: Request, res: Response, next: () => void) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    next();
  });
  app.use(express.json({ limit: '32kb' }));
  app.use('/api', createApiRateLimiter());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });


  // Public AniList GraphQL proxy — avoids client CORS/rate-limit flakes on mobile.
  const aniListCache = new Map<string, { status: number; body: string; expiresAt: number }>();
  const aniListInFlight = new Map<string, Promise<{ status: number; body: string }>>();

  app.post('/api/anilist/graphql', async (req: Request, res: Response) => {
    try {
      const body = req.body as { query?: unknown; variables?: unknown };
      const query = typeof body?.query === 'string' ? body.query.trim() : '';
      if (!query || query.length > 12000) {
        res.status(400).json({ errors: [{ message: 'Invalid GraphQL query' }] });
        return;
      }
      const variables =
        body?.variables && typeof body.variables === 'object' ? body.variables : {};
      const cacheKey = `${query}::${JSON.stringify(variables)}`;
      const now = Date.now();
      const cached = aniListCache.get(cacheKey);
      if (cached && cached.expiresAt > now) {
        res.status(cached.status);
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'public, max-age=60');
        res.send(cached.body);
        return;
      }

      let pending = aniListInFlight.get(cacheKey);
      if (!pending) {
        pending = (async () => {
          const upstream = await fetch('https://graphql.anilist.co', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              'User-Agent': 'Fuyu/1.0 (AniList catalog proxy)',
            },
            body: JSON.stringify({ query, variables }),
            signal: AbortSignal.timeout(20000),
          });
          const text = await upstream.text();
          if (upstream.ok && !text.includes('"errors"')) {
            if (aniListCache.size >= 200) {
              const oldestKey = aniListCache.keys().next().value;
              if (oldestKey !== undefined) aniListCache.delete(oldestKey);
            }
            aniListCache.set(cacheKey, {
              status: upstream.status,
              body: text,
              expiresAt: Date.now() + 60_000,
            });
          }
          return { status: upstream.status, body: text };
        })().finally(() => {
          aniListInFlight.delete(cacheKey);
        });
        aniListInFlight.set(cacheKey, pending);
      }

      const result = await pending;
      res.status(result.status);
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', result.status === 200 ? 'public, max-age=60' : 'no-store');
      res.send(result.body);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AniList proxy failed';
      res.status(502).json({ errors: [{ message }] });
    }
  });


  app.get('/api/tmdb/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getTmdbHealth());
  });

  app.get('/api/tmdb/hero', async (req: Request, res: Response) => {
    console.info('[TMDB] route:', req.path);
    const typeParam = (
      parseBoundedText(req.query.type, 10) || parseBoundedText(req.query.mediaType, 10)
    )?.toLowerCase();
    const yearRaw = parseBoundedText(req.query.year, 4);
    const year = yearRaw && /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : undefined;
    const artworkTypeParam = parseBoundedText(req.query.artworkType, 12)?.toLowerCase();
    const artworkType =
      artworkTypeParam === 'logo' || artworkTypeParam === 'hero' || artworkTypeParam === 'poster'
        ? artworkTypeParam
        : undefined;
    const result = await resolveTmdbHero({
      kitsuId: parsePositiveInt(req.query.kitsuId),
      malId: parsePositiveInt(req.query.malId),
      anilistId: parsePositiveInt(req.query.anilistId),
      anikuraId: parsePositiveInt(req.query.anikuraId),
      tmdbId: parsePositiveInt(req.query.tmdbId),
      mediaType: typeParam === 'tv' || typeParam === 'movie' ? typeParam : undefined,
      title: parseBoundedText(req.query.title, 200),
      nativeTitle: parseBoundedText(req.query.nativeTitle ?? req.query.title_native, 200),
      year,
      seasonNumber: /^\d{1,2}$/.test(String(req.query.seasonNumber ?? '')) ? Number(req.query.seasonNumber) : undefined,
      format: parseBoundedText(req.query.format, 30),
      artworkType,
    });
    res.setHeader('Cache-Control', result.ok ? 'public, max-age=86400, stale-while-revalidate=3600' : 'no-store');
    res.status(200).json(result);
  });

  app.get('/api/tmdb/thumbnails', async (req: Request, res: Response) => {
    const typeParam = (
      parseBoundedText(req.query.type, 10) || parseBoundedText(req.query.mediaType, 10)
    )?.toLowerCase();
    const yearRaw = parseBoundedText(req.query.year, 4);
    const year = yearRaw && /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : undefined;
    const result = await resolveTmdbThumbnails({
      kitsuId: parsePositiveInt(req.query.kitsuId),
      malId: parsePositiveInt(req.query.malId),
      anilistId: parsePositiveInt(req.query.anilistId),
      anikuraId: parsePositiveInt(req.query.anikuraId),
      tmdbId: parsePositiveInt(req.query.tmdbId),
      mediaType: typeParam === 'tv' || typeParam === 'movie' ? typeParam : undefined,
      title: parseBoundedText(req.query.title, 200),
      nativeTitle: parseBoundedText(req.query.nativeTitle ?? req.query.title_native, 200),
      year,
      seasonNumber: /^\d{1,2}$/.test(String(req.query.seasonNumber ?? '')) ? Number(req.query.seasonNumber) : undefined,
      format: parseBoundedText(req.query.format, 30),
    });
    res.setHeader('Cache-Control', result.ok ? 'public, max-age=86400, stale-while-revalidate=3600' : 'no-store');
    res.status(200).json(result);
  });

  app.get('/api/tmdb/season-artwork', async (req: Request, res: Response) => {
    const directTmdbId = parsePositiveInt(req.query.tmdbId);
    const rawSeason = String(req.query.seasonNumber ?? '').trim();
    const parsedSeason = /^\d{1,2}$/.test(rawSeason) ? Number(rawSeason) : undefined;
    const seasonTitle = parseBoundedText(req.query.seasonTitle, 200);
    const episodeRangeStart = parsePositiveInt(req.query.episodeRangeStart);

    let tmdbId = directTmdbId;
    let seasonNumber = parsedSeason ?? 1;

    if (!tmdbId || seasonTitle || episodeRangeStart) {
      const target = await resolveTmdbTarget({
        tmdbId: directTmdbId,
        kitsuId: parsePositiveInt(req.query.kitsuId),
        malId: parsePositiveInt(req.query.malId),
        anilistId: parsePositiveInt(req.query.anilistId),
        anikuraId: parsePositiveInt(req.query.anikuraId),
        parentAnilistId: parsePositiveInt(req.query.parentAnilistId),
        parentMalId: parsePositiveInt(req.query.parentMalId),
        parentKitsuId: parsePositiveInt(req.query.parentKitsuId),
        parentTitle: parseBoundedText(req.query.parentTitle, 200),
        episodeCount: parsePositiveInt(req.query.episodeCount),
        title: parseBoundedText(req.query.title, 200),
        nativeTitle: parseBoundedText(req.query.nativeTitle, 200),
        seasonTitle,
        year: parsePositiveInt(req.query.year),
        format: parseBoundedText(req.query.format, 30) || 'TV',
        seasonNumber: parsedSeason,
        episodeRangeStart,
      });
      if (!target) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(200).json({ ok: false, reason: 'no_tmdb_id' });
        return;
      }
      tmdbId = target.tmdbId;
      if (target.mediaType === 'movie') {
        const movieResult = await fetchMovieArtwork(tmdbId, undefined, {
          anilistId: parsePositiveInt(req.query.anilistId),
          malId: parsePositiveInt(req.query.malId),
        });
        res.setHeader('Cache-Control', movieResult.ok ? 'public, max-age=86400, stale-while-revalidate=3600' : 'no-store');
        res.status(200).json(movieResult);
        return;
      }
      if (target.seasonNumber !== null) seasonNumber = target.seasonNumber;
    }

    const result = await fetchSeasonArtwork(tmdbId, seasonNumber, undefined, {
      anilistId: parsePositiveInt(req.query.anilistId),
      malId: parsePositiveInt(req.query.malId),
    });
    res.setHeader('Cache-Control', result.ok ? 'public, max-age=86400, stale-while-revalidate=3600' : 'no-store');
    res.status(200).json(result);
  });

  app.get('/api/tmdb/movie-artwork', async (req: Request, res: Response) => {
    let tmdbId = parsePositiveInt(req.query.tmdbId);
    if (!tmdbId) {
      const target = await resolveTmdbTarget({
        kitsuId: parsePositiveInt(req.query.kitsuId),
        malId: parsePositiveInt(req.query.malId),
        anilistId: parsePositiveInt(req.query.anilistId),
        anikuraId: parsePositiveInt(req.query.anikuraId),
        title: parseBoundedText(req.query.title, 200),
        nativeTitle: parseBoundedText(req.query.nativeTitle, 200),
        year: parsePositiveInt(req.query.year),
        format: 'MOVIE',
      });
      if (!target) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(200).json({ ok: false, reason: 'no_tmdb_id' });
        return;
      }
      tmdbId = target.tmdbId;
    }

    const result = await fetchMovieArtwork(tmdbId, undefined, {
      anilistId: parsePositiveInt(req.query.anilistId),
      malId: parsePositiveInt(req.query.malId),
    });
    res.setHeader('Cache-Control', result.ok ? 'public, max-age=86400, stale-while-revalidate=3600' : 'no-store');
    res.status(200).json(result);
  });

  app.post('/api/auth/signup', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const name = typeof req.body?.name === 'string' ? req.body.name : undefined;
    const result = signupUser({ email, password, name });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.status(201).json(result);
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const result = loginUser({ email, password });
    if (!result.ok) {
      res.status(401).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/auth/exchange', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    if (!code || code.length > 128) {
      res.status(400).json({ ok: false, error: 'Invalid or expired sign-in code.' });
      return;
    }
    for (const provider of ['anilist', 'mal', 'google', 'apple']) {
      const state = getCookie(req, oauthCookieName(provider));
      if (!state) continue;
      const token = consumeOAuthExchangeCode(code, state);
      if (!token) continue;
      clearOAuthStateCookie(res, provider);
      res.json({ ok: true, token });
      return;
    }
    res.status(401).json({ ok: false, error: 'Invalid or expired sign-in code.' });
  });

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const user = getUserFromToken(token);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Not signed in.' });
      return;
    }
    res.json({ ok: true, user });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    logoutToken(token);
    res.json({ ok: true });
  });

  // --- AniList OAuth (HMAC-signed state — works across Render instances) ---
  app.get('/api/auth/anilist', (req: Request, res: Response) => {
    const { configured } = getAniListConfig();
    if (!configured) {
      res.status(503).json({
        ok: false,
        error: 'AniList OAuth is not configured. Set ANILIST_CLIENT_ID and ANILIST_CLIENT_SECRET.',
      });
      return;
    }
    const state = signOAuthState();
    setOAuthStateCookie(res, 'anilist', state);
    setOAuthReturnPathCookie(res, 'anilist', sanitizeInternalReturnPath(req.query.return_to) || '/');
    const url = buildAniListAuthorizeUrl(state);
    if (!url) {
      res.status(503).json({ ok: false, error: 'Could not build AniList authorize URL.' });
      return;
    }
    res.redirect(302, url);
  });

  app.get('/api/auth/anilist/callback', async (req: Request, res: Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const errorParam = typeof req.query.error === 'string' ? req.query.error : '';
    const returnTo = getOAuthReturnPath(req, 'anilist');

    const frontendOrigin =
      process.env.PUBLIC_APP_URL?.trim() ||
      process.env.RENDER_EXTERNAL_URL?.trim() ||
      'https://fuyu-6anq.onrender.com';

    const fail = (msg: string) => {
      clearOAuthReturnPathCookie(res, 'anilist');
      res.redirect(302, buildOAuthCallbackRedirectUrl(
        frontendOrigin,
        returnTo,
        { auth_error: msg }
      ));
    };

    if (errorParam) {
      fail('AniList authorization was denied.');
      return;
    }
    if (!code) {
      fail('Missing authorization code from AniList.');
      return;
    }
    if (!stateCookieMatches(req, 'anilist', state) || !verifyOAuthState(state)) {
      clearOAuthStateCookie(res, 'anilist');
      fail('Invalid or expired OAuth state. Try again.');
      return;
    }

    const tokenResult = await exchangeAniListCode(code);
    if (!tokenResult.ok) {
      fail(tokenResult.error);
      return;
    }

    const viewerResult = await fetchAniListViewer(tokenResult.accessToken);
    if (!viewerResult.ok) {
      fail(viewerResult.error);
      return;
    }

    const session = upsertOAuthUser({
      provider: 'anilist',
      externalId: String(viewerResult.viewer.id),
      name: viewerResult.viewer.name || `AniList ${viewerResult.viewer.id}`,
      accessToken: tokenResult.accessToken,
    });
    if (!session.ok) {
      fail(session.error);
      return;
    }

    clearOAuthReturnPathCookie(res, 'anilist');
    res.redirect(302, buildOAuthSuccessRedirectUrl(
      frontendOrigin,
      returnTo,
      {
        authCode: issueOAuthExchangeCode(session.user.id, state),
        provider: 'anilist',
        importLists: true,
      }
    ));
  });


  // --- MyAnimeList OAuth (PKCE, plain) ---
  app.get('/api/auth/mal', (req: Request, res: Response) => {
    const { configured } = getMalConfig();
    if (!configured) {
      res.status(503).json({
        ok: false,
        error: 'MAL OAuth is not configured. Set MAL_CLIENT_ID on the server.',
      });
      return;
    }
    const { verifier, challenge } = createMalPkce();
    const state = signMalState(verifier);
    setOAuthStateCookie(res, 'mal', state);
    setOAuthReturnPathCookie(res, 'mal', sanitizeInternalReturnPath(req.query.return_to) || '/');
    const url = buildMalAuthorizeUrl(state, challenge);
    if (!url) {
      res.status(503).json({ ok: false, error: 'Could not build MAL authorize URL.' });
      return;
    }
    res.redirect(302, url);
  });

  app.get('/api/auth/mal/callback', async (req: Request, res: Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const errorParam = typeof req.query.error === 'string' ? req.query.error : '';
    const returnTo = getOAuthReturnPath(req, 'mal');

    const frontendOrigin =
      process.env.PUBLIC_APP_URL?.trim() ||
      process.env.RENDER_EXTERNAL_URL?.trim() ||
      'https://fuyu-6anq.onrender.com';

    const fail = (msg: string) => {
      clearOAuthReturnPathCookie(res, 'mal');
      res.redirect(302, buildOAuthCallbackRedirectUrl(
        frontendOrigin,
        returnTo,
        { auth_error: msg }
      ));
    };

    if (errorParam) {
      fail('MyAnimeList authorization was denied.');
      return;
    }
    if (!code) {
      fail('Missing authorization code from MyAnimeList.');
      return;
    }
    const verified = verifyMalState(state);
    if (!stateCookieMatches(req, 'mal', state) || !verified.ok) {
      clearOAuthStateCookie(res, 'mal');
      fail('Invalid or expired OAuth state. Try again.');
      return;
    }

    const tokenResult = await exchangeMalCode(code, verified.verifier);
    if (!tokenResult.ok) {
      fail(tokenResult.error);
      return;
    }

    const userResult = await fetchMalUser(tokenResult.accessToken);
    if (!userResult.ok) {
      fail(userResult.error);
      return;
    }

    const session = upsertOAuthUser({
      provider: 'mal',
      externalId: String(userResult.user.id),
      name: userResult.user.name || `MAL ${userResult.user.id}`,
      accessToken: tokenResult.accessToken,
    });
    if (!session.ok) {
      fail(session.error);
      return;
    }

    clearOAuthReturnPathCookie(res, 'mal');
    res.redirect(302, buildOAuthSuccessRedirectUrl(
      frontendOrigin,
      returnTo,
      {
        authCode: issueOAuthExchangeCode(session.user.id, state),
        provider: 'mal',
        importLists: true,
      }
    ));
  });


  // --- Google OAuth ---
  app.get('/api/auth/google', (req: Request, res: Response) => {
    const { configured } = getGoogleConfig();
    if (!configured) {
      res.status(503).json({
        ok: false,
        error: 'Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
      });
      return;
    }
    const state = signGoogleState();
    setOAuthStateCookie(res, 'google', state);
    setOAuthReturnPathCookie(res, 'google', sanitizeInternalReturnPath(req.query.return_to) || '/');
    const url = buildGoogleAuthorizeUrl(state);
    if (!url) {
      res.status(503).json({ ok: false, error: 'Could not build Google authorize URL.' });
      return;
    }
    res.redirect(302, url);
  });

  app.get('/api/auth/google/callback', async (req: Request, res: Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const errorParam = typeof req.query.error === 'string' ? req.query.error : '';
    const returnTo = getOAuthReturnPath(req, 'google');
    const frontendOrigin =
      process.env.PUBLIC_APP_URL?.trim() ||
      process.env.RENDER_EXTERNAL_URL?.trim() ||
      'https://fuyu-6anq.onrender.com';
    const fail = (msg: string) => {
      clearOAuthReturnPathCookie(res, 'google');
      res.redirect(302, buildOAuthCallbackRedirectUrl(
        frontendOrigin,
        returnTo,
        { auth_error: msg }
      ));
    };
    if (errorParam) {
      fail('Google authorization was denied.');
      return;
    }
    if (!code) {
      fail('Missing authorization code from Google.');
      return;
    }
    if (!stateCookieMatches(req, 'google', state) || !verifyGoogleState(state)) {
      clearOAuthStateCookie(res, 'google');
      fail('Invalid or expired OAuth state. Try again.');
      return;
    }
    const tokenResult = await exchangeGoogleCode(code);
    if (!tokenResult.ok) {
      fail(tokenResult.error);
      return;
    }
    const userResult = await fetchGoogleUser(tokenResult.accessToken);
    if (!userResult.ok) {
      fail(userResult.error);
      return;
    }
    const session = upsertOAuthUser({
      provider: 'google',
      externalId: userResult.user.id,
      name: userResult.user.name,
      accessToken: tokenResult.accessToken,
    });
    if (!session.ok) {
      fail(session.error);
      return;
    }
    clearOAuthReturnPathCookie(res, 'google');
    res.redirect(302, buildOAuthSuccessRedirectUrl(
      frontendOrigin,
      returnTo,
      {
        authCode: issueOAuthExchangeCode(session.user.id, state),
        provider: 'google',
      }
    ));
  });

  // --- Kitsu (password grant) ---
  app.post('/api/auth/kitsu', async (req: Request, res: Response) => {
    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const tokenResult = await loginKitsuPassword(username, password);
    if (!tokenResult.ok) {
      res.status(401).json({ ok: false, error: tokenResult.error });
      return;
    }
    const userResult = await fetchKitsuUser(tokenResult.accessToken);
    if (!userResult.ok) {
      res.status(502).json({ ok: false, error: userResult.error });
      return;
    }
    const session = upsertOAuthUser({
      provider: 'kitsu',
      externalId: userResult.user.id,
      name: userResult.user.name,
      accessToken: tokenResult.accessToken,
    });
    if (!session.ok) {
      res.status(500).json({ ok: false, error: session.error });
      return;
    }
    res.json({ ok: true, token: session.token, user: session.user, importLists: true });
  });

  app.get('/api/auth/kitsu/lists', async (req: Request, res: Response) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const full = getFullUserRecordFromToken(token);
    if (!full) {
      res.status(401).json({ ok: false, error: 'Not signed in.' });
      return;
    }
    if (!full.oauthAccessToken || full.oauthProvider !== 'kitsu' || !full.externalId) {
      res.status(400).json({ ok: false, error: 'Not linked to Kitsu.' });
      return;
    }
    const listResult = await fetchKitsuLibrary(full.oauthAccessToken, full.externalId);
    if (!listResult.ok) {
      res.status(502).json({ ok: false, error: listResult.error });
      return;
    }
    res.json({
      ok: true,
      count: listResult.entries.length,
      entries: listResult.entries.map((e) => ({
        animeId: String(e.mediaId),
        status: mapKitsuStatus(e.status),
        progress: e.progress,
        score: e.score,
        title: e.title,
        coverImage: e.coverImage,
      })),
    });
  });

  // --- Apple Sign In ---
  app.get('/api/auth/apple', (req: Request, res: Response) => {
    const { configured } = getAppleConfig();
    if (!configured) {
      res.status(503).json({
        ok: false,
        error:
          'Apple Sign In is not configured. Set APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY.',
      });
      return;
    }
    const state = signAppleState();
    setOAuthStateCookie(res, 'apple', state);
    setOAuthReturnPathCookie(res, 'apple', sanitizeInternalReturnPath(req.query.return_to) || '/');
    const url = buildAppleAuthorizeUrl(state);
    if (!url) {
      res.status(503).json({ ok: false, error: 'Could not build Apple authorize URL.' });
      return;
    }
    res.redirect(302, url);
  });

  app.get('/api/auth/apple/callback', async (req: Request, res: Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const errorParam = typeof req.query.error === 'string' ? req.query.error : '';
    const returnTo = getOAuthReturnPath(req, 'apple');
    const frontendOrigin =
      process.env.PUBLIC_APP_URL?.trim() ||
      process.env.RENDER_EXTERNAL_URL?.trim() ||
      'https://fuyu-6anq.onrender.com';
    const fail = (msg: string) => {
      clearOAuthReturnPathCookie(res, 'apple');
      res.redirect(302, buildOAuthCallbackRedirectUrl(
        frontendOrigin,
        returnTo,
        { auth_error: msg }
      ));
    };
    if (errorParam) {
      fail('Apple authorization was denied.');
      return;
    }
    if (!code) {
      fail('Missing authorization code from Apple.');
      return;
    }
    if (!stateCookieMatches(req, 'apple', state) || !verifyAppleState(state)) {
      clearOAuthStateCookie(res, 'apple');
      fail('Invalid or expired OAuth state. Try again.');
      return;
    }
    const tokenResult = await exchangeAppleCode(code);
    if (!tokenResult.ok) {
      fail(tokenResult.error);
      return;
    }
    const appleUser = parseAppleIdToken(tokenResult.idToken);
    if (!appleUser) {
      fail('Could not read Apple user identity.');
      return;
    }
    const session = upsertOAuthUser({
      provider: 'apple',
      externalId: appleUser.id,
      name: appleUser.name,
      accessToken: tokenResult.accessToken,
    });
    if (!session.ok) {
      fail(session.error);
      return;
    }
    clearOAuthReturnPathCookie(res, 'apple');
    res.redirect(302, buildOAuthSuccessRedirectUrl(
      frontendOrigin,
      returnTo,
      {
        authCode: issueOAuthExchangeCode(session.user.id, state),
        provider: 'apple',
      }
    ));
  });

  app.get('/api/auth/mal/lists', async (req: Request, res: Response) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const full = getFullUserRecordFromToken(token);
    if (!full) {
      res.status(401).json({ ok: false, error: 'Not signed in.' });
      return;
    }
    if (!full.oauthAccessToken || full.oauthProvider !== 'mal') {
      res.status(400).json({
        ok: false,
        error: 'This account is not linked to MyAnimeList with a stored access token.',
      });
      return;
    }
    const listResult = await fetchMalAnimeList(full.oauthAccessToken);
    if (!listResult.ok) {
      res.status(502).json({ ok: false, error: listResult.error });
      return;
    }
    res.json({
      ok: true,
      count: listResult.entries.length,
      entries: listResult.entries.map((e) => ({
        animeId: String(e.mediaId),
        status: mapMalStatus(e.status),
        progress: e.progress,
        score: e.score,
        title: e.title,
        coverImage: e.coverImage,
      })),
    });
  });

  app.get('/api/auth/anilist/lists', async (req: Request, res: Response) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const full = getFullUserRecordFromToken(token);
    if (!full) {
      res.status(401).json({ ok: false, error: 'Not signed in.' });
      return;
    }
    if (!full.oauthAccessToken || full.oauthProvider !== 'anilist') {
      res.status(400).json({
        ok: false,
        error: 'This account is not linked to AniList with a stored access token.',
      });
      return;
    }
    const externalId = full.externalId ? Number(full.externalId) : NaN;
    const userIdentifier =
      Number.isSafeInteger(externalId) && externalId > 0
        ? externalId
        : full.name.trim();
    if (!userIdentifier) {
      res.status(400).json({ ok: false, error: 'Missing AniList user ID or username.' });
      return;
    }
    // The backend deliberately sends the stored AniList OAuth access token to GraphQL.
    // This is required for private MediaListCollection data and never leaves this server.
    const listResult = await fetchAniListMediaList(full.oauthAccessToken, userIdentifier);
    if (!listResult.ok) {
      res.status(502).json(listResult);
      return;
    }

    const statusMap: Record<AniListMediaStatus, string> = {
      CURRENT: 'watching',
      REPEATING: 'watching',
      PLANNING: 'planToWatch',
      COMPLETED: 'completed',
      DROPPED: 'dropped',
      PAUSED: 'paused',
    };
    const serializeMedia = (
      entry: AniListMediaEntry,
      status?: AniListMediaStatus,
      progress = 0,
      score = 0
    ) => ({
      animeId: String(entry.mediaId),
      ...(status ? { status } : {}),
      progress,
      score,
      title: entry.title,
      englishTitle: entry.englishTitle,
      romajiTitle: entry.romajiTitle,
      nativeTitle: entry.nativeTitle,
      coverImage: entry.coverImage,
      coverColor: entry.coverColor,
      bannerImage: entry.bannerImage,
      episodes: entry.episodes,
      duration: entry.duration,
      studio: entry.studio,
      format: entry.format,
      seasonYear: entry.seasonYear,
      genres: entry.genres,
      averageScore: entry.averageScore,
      idMal: entry.idMal,
    });

    const entries = listResult.user.entries.map((entry) => ({
      ...serializeMedia(entry, entry.status, entry.progress, entry.score),
      status: statusMap[entry.status] || 'planToWatch',
    }));
    const lists = listResult.user.lists.map((list) => ({
      ...list,
      entries: list.entries.map((entry) =>
        serializeMedia(entry, entry.status, entry.progress, entry.score)
      ),
    }));
    const favorites = listResult.user.favorites.map((entry) => serializeMedia(entry));

    res.json({
      ok: true,
      count: entries.length,
      entries,
      lists,
      favorites,
      username: listResult.user.name || full.name,
      userId: listResult.user.id || (Number.isSafeInteger(externalId) ? externalId : undefined),
      user: {
        id: full.id,
        name: full.name,
        provider: 'anilist',
        externalId: full.externalId,
      },
    });
  });



  app.get('/api/metadata/anikura/:resource', async (req: Request, res: Response) => {
    const resource = parseBoundedText(req.params.resource, 20)?.toLowerCase();
    const endpointByResource: Record<string, { path: string; cacheSeconds: number }> = {
      catalog: { path: '/catalog', cacheSeconds: 600 },
      search: { path: '/search', cacheSeconds: 300 },
      top: { path: '/top', cacheSeconds: 300 },
      trending: { path: '/trending', cacheSeconds: 300 },
      schedule: { path: '/schedule', cacheSeconds: 300 },
      comments: { path: '/comments', cacheSeconds: 240 },
    };
    const endpoint = resource ? endpointByResource[resource] : undefined;
    if (!endpoint) {
      res.status(404).json({ ok: false, error: 'Unknown Anikura metadata endpoint.' });
      return;
    }

    const params = new URLSearchParams();
    const readId = (name: string, allowLabel = false): string | undefined => {
      const raw = parseBoundedText(req.query[name], 80);
      if (!raw) return undefined;
      return allowLabel ? (/^[a-zA-Z0-9_-]+$/.test(raw) ? raw : undefined) : (parsePositiveInt(raw) ? raw : undefined);
    };

    if (resource === 'catalog') {
      for (const name of ['mal', 'anilist', 'tmdb']) {
        const value = readId(name);
        if (value) params.set(name, value);
      }
      const anikuraId = readId('id', true);
      if (anikuraId) params.set('id', anikuraId);
      if (params.size === 0) {
        res.status(400).json({ ok: false, error: 'Provide a MAL, AniList, TMDB, or Anikura ID.' });
        return;
      }
    } else if (resource === 'search') {
      const query = parseBoundedText(req.query.q, 200);
      if (!query) {
        res.status(400).json({ ok: false, error: 'Provide a search query.' });
        return;
      }
      params.set('q', query);
      const light = parseBoundedText(req.query.light, 5)?.toLowerCase();
      if (light === 'true' || light === 'false') params.set('light', light);
    } else if (resource === 'top') {
      const filter = parseBoundedText(req.query.filter, 20)?.toLowerCase();
      if (filter !== 'airing' && filter !== 'popular') {
        res.status(400).json({ ok: false, error: 'Top filter must be airing or popular.' });
        return;
      }
      const page = parsePositiveInt(req.query.page) || 1;
      const limit = Math.min(50, parsePositiveInt(req.query.limit) || 24);
      params.set('filter', filter);
      params.set('page', String(page));
      params.set('limit', String(limit));
    } else if (resource === 'trending') {
      const windowName = parseBoundedText(req.query.window, 20) || '24h';
      if (!/^[a-zA-Z0-9_-]+$/.test(windowName)) {
        res.status(400).json({ ok: false, error: 'Invalid trending window.' });
        return;
      }
      const limit = Math.min(50, parsePositiveInt(req.query.limit) || 10);
      params.set('window', windowName);
      params.set('limit', String(limit));
    } else if (resource === 'schedule') {
      const date = parseBoundedText(req.query.date, 10);
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        res.status(400).json({ ok: false, error: 'Schedule date must use YYYY-MM-DD.' });
        return;
      }
      params.set('date', date);
    } else if (resource === 'comments') {
      const mal = readId('mal');
      const episode = readId('episode');
      if (!mal || !episode) {
        res.status(400).json({ ok: false, error: 'A MAL ID and episode number are required.' });
        return;
      }
      params.set('mal', mal);
      params.set('episode', episode);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      const upstreamUrl = new URL(`https://anikura.club/api/v1${endpoint.path}`);
      upstreamUrl.search = params.toString();
      const upstreamHeaders: Record<string, string> = {
        Accept: 'application/json',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Referer: 'https://anikura.club/',
        'Accept-Language': 'en-US,en;q=0.9',
      };
      let upstream = await fetch(upstreamUrl, {
        method: 'GET',
        headers: upstreamHeaders,
        signal: controller.signal,
      });
      if (!upstream.ok && [403, 429, 500, 502, 503].includes(upstream.status)) {
        await new Promise((r) => setTimeout(r, 400));
        upstream = await fetch(upstreamUrl, {
          method: 'GET',
          headers: upstreamHeaders,
          signal: controller.signal,
        });
      }
      const payload = await upstream.json() as unknown;
      const envelope = payload && typeof payload === 'object' && !Array.isArray(payload)
        ? payload as { ok?: unknown; data?: unknown; error?: unknown }
        : null;

      if (!upstream.ok || envelope?.ok !== true) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(502).json({
          ok: false,
          error: typeof envelope?.error === 'string' && envelope.error.trim()
            ? envelope.error.slice(0, 300)
            : 'Anikura metadata is temporarily unavailable.',
        });
        return;
      }

      res.setHeader('Cache-Control', `public, max-age=${endpoint.cacheSeconds}, stale-while-revalidate=60`);
      res.json({ ok: true, data: envelope.data });
    } catch {
      if (!res.headersSent && !res.writableEnded) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(controller.signal.aborted ? 504 : 502).json({
          ok: false,
          error: controller.signal.aborted
            ? 'Anikura metadata request timed out.'
            : 'Anikura metadata is temporarily unavailable.',
        });
      }
    } finally {
      clearTimeout(timeout);
    }
  });

  app.get('/api/meta/:id', async (req: Request, res: Response) => {
    const rawId = parseBoundedText(req.params.id, 120);
    if (!rawId) {
      res.status(400).json({ ok: false, error: 'Provide a valid anime or Kitsu ID.' });
      return;
    }

    const kitsuId = parsePositiveInt(req.query.kitsuId);
    const title = parseBoundedText(req.query.title, 200);
    const rawType = parseBoundedText(req.query.type, 10)?.toLowerCase();
    const type: 'series' | 'movie' | undefined =
      rawType === 'movie' || rawType === 'series' ? rawType : undefined;

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });

    try {
      const result = await fetchAioMeta(rawId, {
        kitsuId,
        title,
        type,
        signal: controller.signal,
      });

      if (!result) {
        res.setHeader('Cache-Control', 'public, max-age=120');
        res.status(404).json({ ok: false, error: 'Metadata not found for this title.' });
        return;
      }

      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.json({
        ok: true,
        kitsuId: result.kitsuId,
        name: result.meta.name,
        description: result.meta.description,
        poster: result.meta.poster,
        background: result.meta.background,
        logo: result.meta.logo,
        videos: result.meta.videos,
        meta: result.meta,
      });
    } catch {
      res.status(502).json({ ok: false, error: 'Failed to load metadata from AIO Metadata.' });
    }
  });

  const formatStreamResponse = (stream: StreamResult) => {
    const isP2P =
      stream.isP2P ||
      (Boolean(stream.infoHash) && !stream.m3u8Url && !stream.videoUrl);
    const hasCustomHeaders = Object.keys(stream.headers ?? {}).length > 0;
    const proxyActive =
      isLocalProxyEnabled() &&
      !stream.alreadyProxied &&
      !isP2P &&
      (stream.isHls !== false || hasCustomHeaders);
    if (!proxyActive) {
      return {
        ...stream,
        useLocalProxy: false,
      };
    }

    const proxiedStreamUrl = buildUnifiedProxyUrl(stream.m3u8Url, stream.headers);
    const proxiedSubtitles = (stream.subtitles ?? []).map((sub) => ({
      ...sub,
      url:
        sub.url.startsWith('/api/subtitle-proxy') || sub.url.startsWith('/')
          ? sub.url
          : buildSubtitleProxyUrl(sub.url, stream.headers),
    }));

    return {
      ...stream,
      m3u8Url: proxiedStreamUrl,
      videoUrl: proxiedStreamUrl,
      playUrl: stream.playUrl ?? stream.m3u8Url,
      upstreamUrl: stream.m3u8Url,
      subtitles: proxiedSubtitles,
      alreadyProxied: true,
      useLocalProxy: true,
    };
  };

  app.options(
    ['/api/stream/*', '/api/proxy', '/api/subtitle-proxy'],
    (_req: Request, res: Response) => {
      for (const [k, v] of Object.entries(CORS_HEADERS)) {
        res.setHeader(k, v);
      }
      res.status(204).end();
    }
  );

  app.get('/api/stream/providers', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      providers: getProviderStatuses(),
      useLocalProxy: isLocalProxyEnabled(),
      webtorConfigured: isWebtorConfigured(),
    });
  });

  app.get('/api/stream/diagnostics', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const diagnostics = await runProviderDiagnostics();
    res.json({
      ok: true,
      useLocalProxy: isLocalProxyEnabled(),
      diagnostics,
    });
  });

  app.post('/api/stream/warmup', async (_req: Request, res: Response) => {
    await warmupProviders();
    res.json({ ok: true });
  });

  const handleStreamRequest = async (req: Request, res: Response) => {
    const kitsuId =
      parsePositiveInt(req.params.kitsuId) ??
      parsePositiveInt(req.query.kitsuId) ??
      parsePositiveInt(req.query.id);
    const anilistIdParam =
      parseBoundedText(req.query.anilistId, 120) ||
      parseBoundedText(req.query.episodeId, 300);
    const tmdbId = parsePositiveInt(req.query.tmdbId);
    const title = parseBoundedText(req.query.title, 200);
    const episode =
      parsePositiveInt(req.params.episode) ??
      parsePositiveInt(req.query.ep) ??
      parsePositiveInt(req.query.episode) ??
      1;
    const rawAudio = parseBoundedText(req.query.audio, 10)?.toLowerCase();
    const preferDub = rawAudio === 'dub';
    const rawProvider = parseBoundedText(req.query.provider, 30)?.toLowerCase();
    const provider: StreamProviderId =
      rawProvider === 'anikoto' ||
      rawProvider === 'animee' ||
      rawProvider === 'acuanime' ||
      rawProvider === 'stremio' ||
      rawProvider === 'torrentio' ||
      rawProvider === 'fallback'
        ? rawProvider
        : 'auto';
    const skipFirst =
      req.query.skipFirst === 'true' || req.query.skipFirst === '1';
    const pinnedUpstream = parseBoundedText(req.query.pinned, 2000);

    if (!kitsuId && !anilistIdParam && !tmdbId && !title) {
      res
        .status(400)
        .json({ ok: false, error: 'Provide kitsuId, anilistId, tmdbId, or title.' });
      return;
    }

    try {
      const stream = await resolveStream(anilistIdParam, episode, preferDub, {
        kitsuId,
        title,
        tmdbId,
        provider,
        skipFirst,
        pinnedUpstream,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        ...formatStreamResponse(stream),
        providers: getProviderStatuses(),
      });
    } catch (error) {
      res.setHeader('Cache-Control', 'no-store');
      if (error instanceof StreamResolutionError) {
        res.status(200).json({
          ok: false,
          error: error.message,
          resolutionError: error.toJSON(),
          providers: getProviderStatuses(),
        });
        return;
      }
      res.status(200).json({
        ok: false,
        error:
          'Stream providers are currently down. Please try again later or select a different episode.',
        resolutionError: new StreamResolutionError({
          message:
            'Stream providers are currently down. Please try again later or select a different episode.',
          code: 'ALL_FAILED',
          attemptedProviders: ['anikoto', 'animee', 'acuanime', 'stremio', 'torrentio'],
        }).toJSON(),
        providers: getProviderStatuses(),
      });
    }
  };

  app.get('/api/stream', handleStreamRequest);
  app.get('/api/stream/:kitsuId/:episode', handleStreamRequest);
  app.get('/api/stremio/stream', handleStreamRequest);
  app.get('/api/stremio/stream/:kitsuId/:episode', handleStreamRequest);
  app.get('/api/stream/resolve', handleStreamRequest);

  app.get('/api/subtitle-proxy', async (req: Request, res: Response) => {
    for (const [k, v] of Object.entries(CORS_HEADERS)) {
      res.setHeader(k, v);
    }

    const rawUrl = typeof req.query.url === 'string' ? req.query.url : null;
    const referer = typeof req.query.ref === 'string' ? req.query.ref : null;
    const userAgent = typeof req.query.ua === 'string' ? req.query.ua : null;

    const upstreamUrl = validateUpstreamUrl(rawUrl);
    if (!upstreamUrl) {
      res.status(400).json({ error: 'Invalid or disallowed subtitle URL' });
      return;
    }

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      const upstreamRes = await fetchPublicUpstream(upstreamUrl, {
        method: 'GET',
        headers: {
          ...buildUpstreamHeaders(referer, userAgent),
          Accept: 'text/vtt, text/plain;q=0.9, */*;q=0.8',
        },
        signal: controller.signal,
      });

      if (!upstreamRes.ok) {
        void upstreamRes.body?.cancel().catch(() => {});
        const status =
          upstreamRes.status === 403 || upstreamRes.status === 404
            ? upstreamRes.status
            : 502;
        res
          .status(status)
          .json({ error: `Upstream subtitle returned HTTP ${upstreamRes.status}` });
        return;
      }

      const rawText = await readResponseTextLimited(upstreamRes, 2 * 1024 * 1024);
      const trimmed = rawText.replace(/^\uFEFF/, '').trimStart();
      const vttText = /^WEBVTT\b/i.test(trimmed)
        ? rawText
        : `WEBVTT\n\n${trimmed
            .replace(/\r\n/g, '\n')
            .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')}`;
      res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.status(200).send(vttText);
    } catch (error) {
      if (!res.headersSent) {
        res.status(502).json({
          error:
            error instanceof Error ? error.message : 'Subtitle proxy request failed',
        });
      }
    }
  });

  app.get('/api/img', async (req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type');

    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl || rawUrl.length > 4096) {
      res.status(400).json({ error: 'Missing or invalid image URL' });
      return;
    }

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      const result = await fetchAllowlistedImage(rawUrl, { signal: controller.signal });
      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Content-Length', String(result.bytes.byteLength));
      res.status(200).send(Buffer.from(result.bytes));
    } catch (error) {
      if (res.headersSent) return;
      if (error instanceof ImgProxyError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      res.status(502).json({
        error: error instanceof Error ? error.message : 'Image proxy request failed',
      });
    }
  });

  app.get('/api/proxy', async (req: Request, res: Response) => {
    for (const [k, v] of Object.entries(CORS_HEADERS)) {
      res.setHeader(k, v);
    }

    const rawUrl = typeof req.query.url === 'string' ? req.query.url : null;
    const referer = typeof req.query.ref === 'string' ? req.query.ref : null;
    const userAgent = typeof req.query.ua === 'string' ? req.query.ua : null;

    const upstreamUrl = validateUpstreamUrl(rawUrl);
    if (!upstreamUrl) {
      res.status(400).json({ error: 'Invalid or disallowed upstream URL' });
      return;
    }

    const upstreamHeaders = buildUpstreamHeaders(referer, userAgent);
    const rangeHeader = req.headers.range;
    if (typeof rangeHeader === 'string' && rangeHeader.trim()) {
      upstreamHeaders['Range'] = rangeHeader;
    } else {
      const cacheKey = `unified|${upstreamUrl.toString()}|${referer ?? ''}|${userAgent ?? ''}`;
      const cached = playlistCache.get(cacheKey);
      if (cached) {
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        res.setHeader('Cache-Control', 'public, max-age=15');
        res.status(200).send(cached);
        return;
      }
    }

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      const upstreamRes = await fetchPublicUpstream(upstreamUrl, {
        method: 'GET',
        headers: upstreamHeaders,
        signal: controller.signal,
      });

      if (!upstreamRes.ok || !upstreamRes.body) {
        const status =
          upstreamRes.status === 403 || upstreamRes.status === 404
            ? upstreamRes.status
            : 502;
        res
          .status(status)
          .json({ error: `Upstream proxy returned HTTP ${upstreamRes.status}` });
        return;
      }

      const finalUrl = upstreamRes.url || upstreamUrl.toString();
      const contentType = upstreamRes.headers.get('content-type');
      const kind = classifyProxyResponseKind(finalUrl, contentType);

      if (kind === 'manifest') {
        const manifestText = await readResponseTextLimited(upstreamRes, 2 * 1024 * 1024);
        if (!/#EXTM3U/i.test(manifestText)) {
          res.status(502).json({
            error: 'Upstream playlist did not return a valid #EXTM3U manifest',
          });
          return;
        }
        const rewritten = rewriteM3u8Playlist(
          manifestText,
          finalUrl,
          referer,
          userAgent,
          'unified'
        );
        const cacheKey = `unified|${upstreamUrl.toString()}|${referer ?? ''}|${userAgent ?? ''}`;
        playlistCache.set(cacheKey, rewritten);
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        res.setHeader('Cache-Control', 'public, max-age=15');
        res.status(200).send(rewritten);
        return;
      }

      if (kind === 'inspect') {
        const buf = Buffer.from(await readResponseBytesLimited(upstreamRes, 2 * 1024 * 1024));
        const headText = buf.subarray(0, 64).toString('utf8').trimStart();
        if (headText.startsWith('#EXTM3U')) {
          const rewritten = rewriteM3u8Playlist(
            buf.toString('utf8'),
            finalUrl,
            referer,
            userAgent,
            'unified'
          );
          const cacheKey = `unified|${upstreamUrl.toString()}|${referer ?? ''}|${userAgent ?? ''}`;
          playlistCache.set(cacheKey, rewritten);
          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
          res.setHeader('Cache-Control', 'public, max-age=15');
          res.status(200).send(rewritten);
          return;
        }

        let resolvedTarget = upstreamUrl;
        try {
          resolvedTarget = new URL(finalUrl);
        } catch {
          // Keep original parsed URL
        }
        res.status(upstreamRes.status === 206 ? 206 : 200);
        res.setHeader(
          'Content-Type',
          inferSegmentContentType(resolvedTarget, contentType)
        );
        res.setHeader('Cache-Control', 'public, max-age=3600, immutable');
        res.setHeader('Content-Length', String(buf.byteLength));
        res.send(buf);
        return;
      }

      let resolvedTarget = upstreamUrl;
      try {
        resolvedTarget = new URL(finalUrl);
      } catch {
        // Keep original parsed URL
      }

      res.status(upstreamRes.status === 206 ? 206 : 200);
      res.setHeader(
        'Content-Type',
        inferSegmentContentType(resolvedTarget, contentType)
      );
      res.setHeader('Cache-Control', 'public, max-age=3600, immutable');

      const contentLength = upstreamRes.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      const contentRange = upstreamRes.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      const acceptRanges = upstreamRes.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);

      const nodeStream = Readable.fromWeb(
        upstreamRes.body as unknown as NodeWebReadableStream
      );
      await pipeline(nodeStream, res);
    } catch (error) {
      if (!res.headersSent) {
        res.status(502).json({
          error:
            error instanceof Error ? error.message : 'Upstream proxy request failed',
        });
      }
    }
  });

  app.get('/api/stream/playlist', async (req: Request, res: Response) => {
    for (const [k, v] of Object.entries(CORS_HEADERS)) {
      res.setHeader(k, v);
    }

    const rawUrl = typeof req.query.url === 'string' ? req.query.url : null;
    const referer = typeof req.query.ref === 'string' ? req.query.ref : null;
    const userAgent = typeof req.query.ua === 'string' ? req.query.ua : null;

    const upstreamUrl = validateUpstreamUrl(rawUrl);
    if (!upstreamUrl) {
      res.status(400).json({ error: 'Invalid or disallowed upstream playlist URL' });
      return;
    }

    const cacheKey = `${upstreamUrl.toString()}|${referer ?? ''}|${userAgent ?? ''}`;
    const cached = playlistCache.get(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.setHeader('Cache-Control', 'public, max-age=15');
      res.status(200).send(cached);
      return;
    }

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      const upstreamRes = await fetchPublicUpstream(upstreamUrl, {
        method: 'GET',
        headers: buildUpstreamHeaders(referer, userAgent),
        signal: controller.signal,
      });

      if (!upstreamRes.ok) {
        const status =
          upstreamRes.status === 403 || upstreamRes.status === 404
            ? upstreamRes.status
            : 502;
        res
          .status(status)
          .json({ error: `Upstream playlist returned HTTP ${upstreamRes.status}` });
        return;
      }

      const contentType = (upstreamRes.headers.get('content-type') || '').toLowerCase();
      const baseUrl = upstreamRes.url || upstreamUrl.toString();
      if (
        (contentType.startsWith('video/') || contentType.includes('matroska')) &&
        !contentType.includes('mpegurl')
      ) {
        void upstreamRes.body?.cancel().catch(() => {});
        res.status(415).json({
          error: 'Upstream stream is direct video rather than an HLS manifest',
          directUrl: baseUrl,
        });
        return;
      }

      const manifestText = await readResponseTextLimited(upstreamRes, 2 * 1024 * 1024);
      if (!/#EXTM3U/i.test(manifestText)) {
        res.status(502).json({
          error: 'Upstream playlist did not return a valid #EXTM3U manifest',
        });
        return;
      }

      const rewritten = rewriteM3u8Playlist(manifestText, baseUrl, referer, userAgent);
      playlistCache.set(cacheKey, rewritten);

      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.setHeader('Cache-Control', 'public, max-age=15');
      res.status(200).send(rewritten);
    } catch (error) {
      if (!res.headersSent) {
        res.status(502).json({
          error:
            error instanceof Error ? error.message : 'Playlist proxy request failed',
        });
      }
    }
  });

  app.get('/api/stream/segment', async (req: Request, res: Response) => {
    for (const [k, v] of Object.entries(CORS_HEADERS)) {
      res.setHeader(k, v);
    }

    const rawUrl = typeof req.query.url === 'string' ? req.query.url : null;
    const referer = typeof req.query.ref === 'string' ? req.query.ref : null;
    const userAgent = typeof req.query.ua === 'string' ? req.query.ua : null;

    const upstreamUrl = validateUpstreamUrl(rawUrl);
    if (!upstreamUrl) {
      res.status(400).json({ error: 'Invalid or disallowed upstream segment URL' });
      return;
    }

    const upstreamHeaders = buildUpstreamHeaders(referer, userAgent);
    const rangeHeader = req.headers.range;
    if (typeof rangeHeader === 'string' && rangeHeader.trim()) {
      upstreamHeaders['Range'] = rangeHeader;
    }

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      const upstreamRes = await fetchPublicUpstream(upstreamUrl, {
        method: 'GET',
        headers: upstreamHeaders,
        signal: controller.signal,
      });

      if (!upstreamRes.ok || !upstreamRes.body) {
        const status =
          upstreamRes.status === 403 || upstreamRes.status === 404
            ? upstreamRes.status
            : 502;
        res
          .status(status)
          .json({ error: `Upstream segment returned HTTP ${upstreamRes.status}` });
        return;
      }

      res.status(upstreamRes.status === 206 ? 206 : 200);
      res.setHeader(
        'Content-Type',
        inferSegmentContentType(upstreamUrl, upstreamRes.headers.get('content-type'))
      );
      res.setHeader('Cache-Control', 'public, max-age=3600, immutable');

      const contentLength = upstreamRes.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      const contentRange = upstreamRes.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      const acceptRanges = upstreamRes.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);

      const nodeStream = Readable.fromWeb(
        upstreamRes.body as unknown as NodeWebReadableStream
      );
      await pipeline(nodeStream, res);
    } catch {
      if (!res.headersSent) {
        res.status(502).json({ error: 'Segment proxy stream failed' });
      }
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use('/api', (_req: Request, res: Response) => {
      res.status(404).json({ ok: false, error: 'API route not found' });
    });
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req: Request, res: Response) => {
      const reqPath = req.path || '';
      if (
        reqPath.startsWith('/assets/') ||
        reqPath.startsWith('/src/') ||
        /\.(?:js|mjs|cjs|ts|tsx|jsx|css|map|json|svg|png|jpe?g|webp|ico|woff2?)$/i.test(reqPath)
      ) {
        res.status(404).type('text/plain').send('Asset not found');
        return;
      }
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

void createServer().catch((err: unknown) => {
  console.error('[server] failed to start:', err);
  process.exit(1);
});

process.on('SIGTERM', () => {
  console.warn('[server] received SIGTERM — shutting down');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.warn('[server] received SIGINT — shutting down');
  process.exit(0);
});
