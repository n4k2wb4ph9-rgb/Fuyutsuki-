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
import { fetchAioMeta } from './lib/aioMetadata.ts';
import {
  getProviderStatuses,
  resolveStream,
  runProviderDiagnostics,
  StreamResolutionError,
  warmupProviders,
  type StreamProviderId,
  type StreamResult,
} from './lib/stream-providers/index.ts';
import {
  CORS_HEADERS,
  buildSubtitleProxyUrl,
  buildUnifiedProxyUrl,
  buildUpstreamHeaders,
  classifyProxyResponseKind,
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
    const proxyActive = isLocalProxyEnabled() && !stream.alreadyProxied;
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
      rawProvider === 'acuanime' ||
      rawProvider === 'stremio' ||
      rawProvider === 'fallback'
        ? rawProvider
        : 'auto';
    const skipFirst =
      req.query.skipFirst === 'true' || req.query.skipFirst === '1';
    const pinnedUpstream = parseBoundedText(req.query.pinned, 60);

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
          attemptedProviders: ['acuanime', 'stremio'],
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
      const upstreamRes = await fetch(upstreamUrl.toString(), {
        method: 'GET',
        redirect: 'follow',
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

      const vttText = await upstreamRes.text();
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
      const upstreamRes = await fetch(upstreamUrl.toString(), {
        method: 'GET',
        redirect: 'follow',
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
        const manifestText = await upstreamRes.text();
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
        const buf = Buffer.from(await upstreamRes.arrayBuffer());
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

      const manifestText = await upstreamRes.text();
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
