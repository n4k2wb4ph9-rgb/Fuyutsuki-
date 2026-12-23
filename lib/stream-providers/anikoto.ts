/**
 * Anikoto provider — Arisu-Yamabuki Anikoto-API + MegaPlay sources.
 *
 * Flow:
 * 1. Resolve anime id via /page?name={slug} (or /info metadata)
 * 2. GET /episodes?id={id} → episode data_id / embed urls
 * 3. Optional: fetch embed HTML and extract data-id via regex
 * 4. GET megaplay.buzz/stream/getSources?id=… → m3u8 (or derive from image path)
 */

import {
  StreamResolutionError,
  type ResolveStreamParams,
  type StreamProvider,
  type StreamResult,
  type StreamSubtitle,
} from './types.ts';

const DEFAULT_ANIKOTO_BASE = 'https://anikoto-api-glng.onrender.com';
const DEFAULT_ANIKOTO_SITE_BASE = 'https://anikototv.bz';
const MEGAPLAY_SOURCES = 'https://megaplay.buzz/stream/getSources';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const DATA_ID_RE = /\bdata-id=["'](\d+)["']/i;
const WATCH_SLUG_RE = /\/watch\/([a-z0-9-]+)(?:\/|["'?])/gi;
const HASHED_SLUG_RE = /-[a-z0-9]{4,6}$/i;
const SEARCH_CACHE_TTL_MS = 15 * 60 * 1000;
const slugSearchCache = new Map<string, { expiresAt: number; slugs: string[] }>();

export function getAnikotoBaseUrl(): string {
  const raw =
    process.env.ANIKOTO_API_BASE?.trim() ||
    process.env.ANIKOTO_BASE_URL?.trim() ||
    DEFAULT_ANIKOTO_BASE;
  return raw.replace(/\/+$/, '');
}

export function getAnikotoSiteBaseUrl(): string {
  const raw = process.env.ANIKOTO_SITE_BASE?.trim() || DEFAULT_ANIKOTO_SITE_BASE;
  return raw.replace(/\/+$/, '');
}

export function titleToAnikotoSlug(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019'`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

/**
 * Variant matching Anikoto's own slug convention where apostrophes become hyphens
 * (e.g. "Journey's" -> "journey-s").
 */
export function titleToAnikotoHyphenSlug(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

function stripAnikotoHashSuffix(slug: string): string {
  return slug.toLowerCase().replace(HASHED_SLUG_RE, '');
}

export function rankAnikotoSlugs(slugs: string[], title: string): string[] {
  const compactTarget = titleToAnikotoSlug(title);
  const hyphenTarget = titleToAnikotoHyphenSlug(title);
  const targetTokens = new Set(hyphenTarget.split('-').filter((t) => t.length > 1));
  const queryHasSeason = /\b(season\s*\d+|part\s*\d+|cour\s*\d+|s\d+|2nd|3rd|4th|ii|iii|iv|movie|ova|special|mini)\b/i.test(title);

  const scored = Array.from(new Set(slugs.map((s) => s.toLowerCase().trim()).filter(Boolean)))
    .map((slug) => {
      const base = stripAnikotoHashSuffix(slug);
      let score = 0;

      if (base === hyphenTarget || base === compactTarget) {
        score += 1000;
      } else if (base.startsWith(hyphenTarget + '-') || base.startsWith(compactTarget + '-')) {
        score += 400;
      }

      const baseTokens = base.split('-').filter((t) => t.length > 1);
      if (targetTokens.size > 0 && baseTokens.length > 0) {
        let overlap = 0;
        for (const tok of baseTokens) {
          if (targetTokens.has(tok)) overlap += 1;
        }
        score += (overlap / targetTokens.size) * 200;
        score -= Math.max(0, baseTokens.length - targetTokens.size) * 18;
      }

      if (
        !queryHasSeason &&
        /-(season-\d+|part-\d+|cour-\d+|movie|ova|special|mini-anime|recap|chibi)(-|$)/i.test(base)
      ) {
        score -= 180;
      }

      return { slug, score };
    })
    .filter((entry) => entry.score > 40)
    .sort((a, b) => b.score - a.score);

  return scored.map((entry) => entry.slug);
}

export function extractAnikotoWatchSlugs(html: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  for (const match of html.matchAll(WATCH_SLUG_RE)) {
    const slug = match[1]?.toLowerCase();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    found.push(slug);
  }
  return found;
}

export async function searchAnikotoSlugs(
  title: string,
  timeoutMs: number
): Promise<string[]> {
  const normalizedKey = titleToAnikotoSlug(title);
  if (!normalizedKey) return [];

  const cached = slugSearchCache.get(normalizedKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.slugs;
  }

  // Use concise primary keyword (before colon or first 4 words) so Anikoto filter returns exact matches
  const primary = title
    .replace(/[\u2018\u2019'`]/g, ' ')
    .split(/[:\-–—]/)[0]
    .trim();
  const keyword =
    primary.length >= 3
      ? primary
      : title.replace(/[\u2018\u2019'`]/g, ' ').split(/\s+/).slice(0, 4).join(' ').trim();
  if (!keyword) return [];

  const url = `${getAnikotoSiteBaseUrl()}/filter?keyword=${encodeURIComponent(keyword)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(timeoutMs, 6_000));
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': UA,
      },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const html = await res.text();
    const rawSlugs = extractAnikotoWatchSlugs(html);
    const ranked = rankAnikotoSlugs(rawSlugs, title).slice(0, 5);
    if (ranked.length > 0) {
      slugSearchCache.set(normalizedKey, {
        expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
        slugs: ranked,
      });
    }
    return ranked;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export function buildAnikotoSlugCandidates(title?: string | null): string[] {
  const out: string[] = [];
  const push = (s?: string | null) => {
    if (!s) return;
    const cleaned = s.trim();
    if (!cleaned) return;
    if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(cleaned)) {
      out.push(cleaned.toLowerCase());
    }
    const hyphenSlug = titleToAnikotoHyphenSlug(cleaned);
    if (hyphenSlug) out.push(hyphenSlug);
    const compactSlug = titleToAnikotoSlug(cleaned);
    if (compactSlug) out.push(compactSlug);
  };

  if (title) {
    push(title);
    const stripped = title
      .replace(/\s*[:\-–]?\s*\b(?:season\s*\d+|\d+(?:st|nd|rd|th)\s+season|part\s*\d+|cour\s*\d+|final\s+season)\b.*$/i, '')
      .trim();
    if (stripped && stripped.toLowerCase() !== title.trim().toLowerCase()) {
      push(stripped);
    }
  }
  return [...new Set(out)];
}

function slugCandidates(params: ResolveStreamParams): string[] {
  return buildAnikotoSlugCandidates(params.title);
}

interface AnikotoEpisode {
  num?: string | number;
  title?: string;
  data_id?: string | number;
  episode_embed_id?: string | number;
  slug?: string;
  embed_url?: { sub?: string; dub?: string } | string;
  embed?: { sub?: string; dub?: string };
}

async function fetchJson<T>(
  url: string,
  options: { timeoutMs?: number; headers?: Record<string, string> } = {}
): Promise<T> {
  const timeoutMs = Math.min(options.timeoutMs ?? 8_000, 12_000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': UA,
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveAnimeId(base: string, slug: string, timeoutMs: number): Promise<string | null> {
  // /page returns the numeric id (JSON string or number)
  try {
    const page = await fetchJson<string | number | { id?: string | number }>(
      `${base}/page?name=${encodeURIComponent(slug)}`,
      { timeoutMs }
    );
    if (typeof page === 'string' || typeof page === 'number') {
      const id = String(page).trim().replace(/^"|"$/g, '');
      if (/^\d+$/.test(id)) return id;
    }
    if (page && typeof page === 'object' && page.id != null) {
      const id = String(page.id).trim();
      if (/^\d+$/.test(id)) return id;
    }
  } catch {
    // fall through to /info
  }

  try {
    const info = await fetchJson<Record<string, unknown>>(
      `${base}/info?name=${encodeURIComponent(slug)}`,
      { timeoutMs }
    );
    const candidates = [info.id, info.anime_id, info.data_id, info.malid];
    for (const c of candidates) {
      if (c == null) continue;
      const id = String(c).trim();
      if (/^\d+$/.test(id)) return id;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/HTTP (?:404|400)\b/.test(msg)) {
      return null;
    }
    throw err;
  }
  return null;
}

function pickEpisode(episodes: AnikotoEpisode[], episode: number): AnikotoEpisode | null {
  if (!Array.isArray(episodes) || episodes.length === 0) return null;
  const target = Math.trunc(episode);
  const byNum = episodes.find((ep) => Number(ep.num) === target || Number(ep.slug) === target);
  if (byNum) return byNum;
  // 1-based index fallback
  if (target >= 1 && target <= episodes.length) return episodes[target - 1];
  return null;
}

function embedUrlFromEpisode(ep: AnikotoEpisode, preferDub: boolean): string | null {
  const bag =
    (typeof ep.embed_url === 'object' && ep.embed_url) ||
    (typeof ep.embed === 'object' && ep.embed) ||
    null;
  if (bag) {
    const sub = typeof bag.sub === 'string' ? bag.sub.trim() : '';
    const dub = typeof bag.dub === 'string' ? bag.dub.trim() : '';
    if (preferDub && dub) return dub;
    if (sub) return sub;
    if (dub) return dub;
  }
  if (typeof ep.embed_url === 'string' && ep.embed_url.trim()) return ep.embed_url.trim();
  return null;
}

async function extractDataIdFromEmbed(embedUrl: string, timeoutMs: number): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(embedUrl, {
      method: 'GET',
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': UA,
        Referer: 'https://megaplay.buzz/',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const html = await res.text();
    const match = html.match(DATA_ID_RE);
    return match?.[1] || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function m3u8FromImagePath(imageUrl?: string): string | null {
  if (!imageUrl || typeof imageUrl !== 'string') return null;
  // …/anime/{a}/{b}/preview/thumbnail.jpg → …/anime/{a}/{b}/master.m3u8
  const m = imageUrl.match(/^(https?:\/\/[^/]+\/anime\/[^/]+\/[^/]+)\//i);
  if (!m) return null;
  return `${m[1]}/master.m3u8`;
}

function collectSubtitles(tracks: unknown): StreamSubtitle[] {
  if (!Array.isArray(tracks)) return [];
  const out: StreamSubtitle[] = [];
  for (const t of tracks) {
    if (!t || typeof t !== 'object') continue;
    const row = t as { file?: string; kind?: string; label?: string; lang?: string };
    if (!row.file || /thumbnail/i.test(row.kind || '') || /thumbnail/i.test(row.file)) continue;
    if (!/^https?:\/\//i.test(row.file)) continue;
    out.push({
      lang: row.lang || row.label || row.kind || 'en',
      url: row.file,
      label: row.label || row.kind || 'Subtitle',
      format: row.file.toLowerCase().includes('.vtt') ? 'vtt' : undefined,
    });
  }
  return out;
}

function extractM3u8FromSourcesPayload(data: Record<string, unknown>): string | null {
  // Direct sources array (unencrypted responses)
  const sources = data.sources;
  if (Array.isArray(sources)) {
    for (const s of sources) {
      if (!s || typeof s !== 'object') continue;
      const file = (s as { file?: string; url?: string }).file || (s as { url?: string }).url;
      if (typeof file === 'string' && /\.m3u8(\?|$)/i.test(file)) return file;
    }
    for (const s of sources) {
      if (!s || typeof s !== 'object') continue;
      const file = (s as { file?: string; url?: string }).file || (s as { url?: string }).url;
      if (typeof file === 'string' && /^https?:\/\//i.test(file)) return file;
    }
  }
  if (typeof data.file === 'string' && /\.m3u8(\?|$)/i.test(data.file)) return data.file;
  if (typeof data.source === 'string' && /\.m3u8(\?|$)/i.test(data.source)) return data.source;

  // Derive from preview image path (works for current MegaPlay CDN layout)
  if (typeof data.image === 'string') {
    const derived = m3u8FromImagePath(data.image);
    if (derived) return derived;
  }
  return null;
}

async function fetchMegaPlaySources(
  dataId: string,
  timeoutMs: number
): Promise<{ m3u8Url: string; subtitles: StreamSubtitle[]; intro?: { start: number; end: number } }> {
  const url = `${MEGAPLAY_SOURCES}?id=${encodeURIComponent(dataId)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json, text/javascript, */*; q=0.01',
        'User-Agent': UA,
        Referer: 'https://megaplay.buzz/',
        Origin: 'https://megaplay.buzz',
        'X-Requested-With': 'XMLHttpRequest',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`MegaPlay getSources HTTP ${res.status}`);
    }
    const data = (await res.json()) as Record<string, unknown>;
    const m3u8Url = extractM3u8FromSourcesPayload(data);
    if (!m3u8Url) {
      throw new Error('MegaPlay response had no playable m3u8 source');
    }
    const intro =
      data.intro &&
      typeof data.intro === 'object' &&
      typeof (data.intro as { start?: number }).start === 'number'
        ? {
            start: Number((data.intro as { start: number }).start) || 0,
            end: Number((data.intro as { end?: number }).end) || 0,
          }
        : undefined;
    return {
      m3u8Url,
      subtitles: collectSubtitles(data.tracks),
      intro: intro && intro.end > intro.start ? intro : undefined,
    };
  } finally {
    clearTimeout(timer);
  }
}

export class AnikotoProvider implements StreamProvider {
  readonly id = 'anikoto' as const;
  readonly name = 'Anikoto';

  isConfigured(): boolean {
    return true;
  }

  async warmup(): Promise<void> {
    try {
      await fetch(getAnikotoBaseUrl() + '/', {
        method: 'GET',
        headers: { 'User-Agent': UA },
        signal: AbortSignal.timeout(4_000),
      });
    } catch {
      // ignore
    }
  }

  async resolve(params: ResolveStreamParams): Promise<StreamResult> {
    const base = getAnikotoBaseUrl();
    const timeoutMs = Math.min(params.timeoutMs ?? 10_000, 12_000);
    const slugs = slugCandidates(params);

    if (slugs.length === 0) {
      throw new StreamResolutionError({
        message: 'Anikoto needs an anime title to resolve streams.',
        code: 'UPSTREAM_ERROR',
        attemptedProviders: [this.name],
        canRetrySkipFirst: false,
      });
    }

    let lastErr = 'not found on Anikoto';
    const rawTitle = params.title?.trim() ?? '';
    const candidateSlugs: string[] = [];

    // If caller already supplied a hashed Anikoto slug, try it first without hitting search.
    if (/^[a-z0-9]+(?:-[a-z0-9]+)*-[a-z0-9]{4,6}$/i.test(rawTitle)) {
      candidateSlugs.push(rawTitle.toLowerCase());
    } else if (rawTitle) {
      const searched = await searchAnikotoSlugs(rawTitle, timeoutMs);
      candidateSlugs.push(...searched);
    }

    for (const s of slugs) {
      if (!candidateSlugs.includes(s)) candidateSlugs.push(s);
    }

    for (const slug of candidateSlugs.slice(0, 3)) {
      try {
        const animeId = await resolveAnimeId(base, slug, timeoutMs);
        if (!animeId) {
          lastErr = `No Anikoto match for "${slug}"`;
          continue;
        }
        const episodes = await fetchJson<AnikotoEpisode[]>(
          `${base}/episodes?id=${encodeURIComponent(animeId)}`,
          { timeoutMs }
        );
        const ep = pickEpisode(episodes, params.episode);
        if (!ep) {
          lastErr = `Episode ${params.episode} not found on Anikoto (id ${animeId})`;
          continue;
        }

        let dataId: string | null = null;
        const embedUrl = embedUrlFromEpisode(ep, params.preferDub);
        if (embedUrl) {
          dataId = await extractDataIdFromEmbed(embedUrl, timeoutMs);
        }
        if (!dataId) {
          const raw =
            ep.data_id ??
            ep.episode_embed_id ??
            (typeof ep.embed_url === 'string' ? null : null);
          if (raw != null && /^\d+$/.test(String(raw).trim())) {
            dataId = String(raw).trim();
          }
        }
        if (!dataId) {
          lastErr = `No MegaPlay data-id for episode ${params.episode}`;
          continue;
        }

        const sources = await fetchMegaPlaySources(dataId, timeoutMs);

        return {
          m3u8Url: sources.m3u8Url,
          videoUrl: sources.m3u8Url,
          playUrl: sources.m3u8Url,
          upstreamUrl: sources.m3u8Url,
          kitsuId: params.kitsuId,
          episode: params.episode,
          subtitles: sources.subtitles,
          headers: {
            Referer: 'https://megaplay.buzz/',
            'User-Agent': UA,
          },
          providerId: 'anikoto',
          providerName: 'Anikoto',
          alreadyProxied: false,
          isHls: true,
          intro: sources.intro,
        };
      } catch (err) {
        lastErr = err instanceof Error ? err.message : String(err);
      }
    }

    throw new StreamResolutionError({
      message: `Anikoto failed: ${lastErr}`,
      code: /timeout|abort/i.test(lastErr) ? 'TIMEOUT' : 'NO_HLS_STREAM',
      attemptedProviders: [this.name],
      canRetrySkipFirst: true,
      details: { lastErr },
    });
  }
}
