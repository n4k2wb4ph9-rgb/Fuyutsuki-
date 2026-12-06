import './lib/loadEnv.ts';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import { fileURLToPath } from 'node:url';
import {
  getImageConfig,
  isTmdbConfigured,
  resolveAnimeArtwork,
  type TmdbMediaType,
} from './lib/tmdbArtwork.ts';
import {
  getProviderStatuses,
  resolveStream,
  runProviderDiagnostics,
  StreamResolutionError,
  warmupProviders,
  type StreamProviderId,
} from './lib/stream-providers/index.ts';
import {
  CORS_HEADERS,
  buildUpstreamHeaders,
  inferSegmentContentType,
  isLocalProxyEnabled,
  playlistCache,
  rewriteM3u8Playlist,
  shouldUseLocalProxy,
  validateUpstreamUrl,
} from './lib/stream/proxyUtils.ts';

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

async function createServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/tmdb/config', async (_req: Request, res: Response) => {
    const configured = isTmdbConfigured();
    if (!configured) {
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.json({ configured: false, config: null });
      return;
    }

    const config = await getImageConfig();
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json({
      configured: true,
      config: config
        ? {
            secureBaseUrl: config.secureBaseUrl,
            logoSizes: config.logoSizes,
            backdropSizes: config.backdropSizes,
            posterSizes: config.posterSizes,
          }
        : null,
    });
  });

  app.get('/api/tmdb/artwork', async (req: Request, res: Response) => {
    const tmdbId = parsePositiveInt(req.query.tmdbId);
    const anilistId = parsePositiveInt(req.query.anilistId);
    const title = parseBoundedText(req.query.title, 200);
    const nativeTitle = parseBoundedText(req.query.nativeTitle, 200);
    const rawMediaType = parseBoundedText(req.query.mediaType, 10)?.toLowerCase();
    const mediaType: TmdbMediaType | undefined =
      rawMediaType === 'tv' || rawMediaType === 'movie' ? rawMediaType : undefined;

    const rawFormat = parseBoundedText(req.query.format, 10)?.toUpperCase();
    const format: 'TV' | 'MOVIE' | undefined =
      rawFormat === 'TV' || rawFormat === 'MOVIE' ? rawFormat : undefined;

    const rawYear = parseBoundedText(req.query.year, 4);
    const year = rawYear && /^\d{4}$/.test(rawYear) ? rawYear : undefined;

    if (!tmdbId && !anilistId && !title && !nativeTitle) {
      res.status(400).json({
        error: 'Provide at least one identifier: tmdbId, anilistId, or title.',
      });
      return;
    }

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });

    try {
      const result = await resolveAnimeArtwork(
        {
          tmdbId,
          mediaType,
          anilistId,
          title,
          nativeTitle,
          year,
          format,
        },
        controller.signal
      );

      res.setHeader(
        'Cache-Control',
        result.configured ? 'public, max-age=3600' : 'public, max-age=60'
      );
      res.json(result);
    } catch {
      res.json({ configured: isTmdbConfigured(), artwork: null });
    }
  });

  app.options('/api/stream/*', (_req: Request, res: Response) => {
    for (const [k, v] of Object.entries(CORS_HEADERS)) {
      res.setHeader(k, v);
    }
    res.status(204).end();
  });

  app.get('/api/stream/providers', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      providers: getProviderStatuses(),
      useLocalProxy: isLocalProxyEnabled(),
    });
  });

  app.get('/api/stream/diagnostics', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const includeExtractProbe =
      req.query.extract === '1' || req.query.extract === 'true';
    const diagnostics = await runProviderDiagnostics({ includeExtractProbe });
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

  app.get('/api/stream/resolve', async (req: Request, res: Response) => {
    const anilistIdParam =
      parseBoundedText(req.query.anilistId, 120) ||
      parseBoundedText(req.query.episodeId, 300);
    const tmdbId = parsePositiveInt(req.query.tmdbId);
    const title = parseBoundedText(req.query.title, 200);
    const episode = parsePositiveInt(req.query.ep) ?? 1;
    const rawAudio = parseBoundedText(req.query.audio, 10)?.toLowerCase();
    const preferDub = rawAudio === 'dub';
    const rawProvider = parseBoundedText(req.query.provider, 30)?.toLowerCase();
    const provider: StreamProviderId =
      rawProvider === 'animesdk' ||
      rawProvider === 'kuhi' ||
      rawProvider === 'anivexa' ||
      rawProvider === 'anipy' ||
      rawProvider === 'fallback' ||
      rawProvider === 'external'
        ? rawProvider
        : 'auto';
    const skipFirst =
      req.query.skipFirst === 'true' || req.query.skipFirst === '1';
    const pinnedUpstream = parseBoundedText(req.query.pinned, 60);

    if (!anilistIdParam && !tmdbId && !title) {
      res.status(400).json({ error: 'Provide anilistId, tmdbId, or title.' });
      return;
    }

    try {
      const stream = await resolveStream(anilistIdParam, episode, preferDub, {
        title,
        tmdbId,
        provider,
        skipFirst,
        pinnedUpstream,
      });
      const useLocalProxy = shouldUseLocalProxy(stream);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        ...stream,
        useLocalProxy,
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
          error instanceof Error ? error.message : 'Failed to resolve stream',
        resolutionError: new StreamResolutionError({
          message: 'Stream unavailable — try another source',
          code: 'ALL_FAILED',
          attemptedProviders: [],
        }).toJSON(),
        providers: getProviderStatuses(),
      });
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
      const upstreamRes = await fetch(upstreamUrl.toString(), {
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

      const manifestText = await upstreamRes.text();
      const baseUrl = upstreamRes.url || upstreamUrl.toString();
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
      const upstreamRes = await fetch(upstreamUrl.toString(), {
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
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req: Request, res: Response) => {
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

void createServer();
