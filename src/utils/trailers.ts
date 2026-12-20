import type { TrailerItem } from '../types/anime';

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** Extracts a YouTube video ID from a raw key or watch/short/embed URL. */
export function extractYouTubeVideoId(urlOrKey?: string | null): string | null {
  if (!urlOrKey) return null;
  const trimmed = urlOrKey.trim();
  if (!trimmed) return null;

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live' || p === 'v');
      if (embedIdx >= 0 && parts[embedIdx + 1] && /^[a-zA-Z0-9_-]{6,20}$/.test(parts[embedIdx + 1])) {
        return parts[embedIdx + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

function inferVideoTypeFromTitle(title: string): string {
  const lower = title.toLowerCase();
  if (/\bteaser\b/.test(lower)) return 'Teaser';
  if (/\bfeaturette\b|\bmaking\b/.test(lower)) return 'Featurette';
  if (/\bbehind the scenes\b|\binterview\b/.test(lower)) return 'Behind the Scenes';
  if (/\brecap\b/.test(lower)) return 'Recap';
  if (/\bclip\b|\bpreview\b/.test(lower)) return 'Clip';
  if (/\bcm\b|\bcommercial\b/.test(lower)) return 'Commercial';
  if (/\bpv\b|\bpromotional\b|\bpromo\b|\btrailer\b/.test(lower)) return 'Trailer';
  return 'Trailer';
}

function normalizeUrlKey(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    parsed.hash = '';
    return parsed.toString().replace(/\/$/, '').toLowerCase();
  } catch {
    return trimmed.toLowerCase();
  }
}

/**
 * Parses Jikan v4 `/anime/{malId}/videos` `data.promo[]` into normalized TrailerItem entries.
 * Preserves every promo/PV/teaser/trailer returned by MyAnimeList without capping.
 */
export function parseJikanPromoVideos(json: unknown): TrailerItem[] {
  const root = asRecord(json);
  const data = asRecord(root?.data);
  const promos = Array.isArray(data?.promo) ? data!.promo : [];
  const results: TrailerItem[] = [];

  for (let idx = 0; idx < promos.length; idx++) {
    const entry = asRecord(promos[idx]);
    const trailer = asRecord(entry?.trailer);
    if (!trailer) continue;

    const rawUrl = typeof trailer.url === 'string' ? trailer.url.trim() : '';
    const rawEmbed = typeof trailer.embed_url === 'string' ? trailer.embed_url.trim() : '';
    const rawYoutubeId =
      typeof trailer.youtube_id === 'string' && trailer.youtube_id.trim()
        ? trailer.youtube_id.trim()
        : extractYouTubeVideoId(rawUrl) || extractYouTubeVideoId(rawEmbed);

    const watchUrl = rawYoutubeId
      ? `https://www.youtube.com/watch?v=${encodeURIComponent(rawYoutubeId)}`
      : rawUrl || rawEmbed;
    if (!watchUrl) continue;

    const title =
      typeof entry?.title === 'string' && entry.title.trim()
        ? entry.title.trim()
        : `Trailer ${idx + 1}`;

    const images = asRecord(trailer.images);
    const thumb =
      (typeof images?.maximum_image_url === 'string' && images.maximum_image_url.trim()) ||
      (typeof images?.large_image_url === 'string' && images.large_image_url.trim()) ||
      (typeof images?.medium_image_url === 'string' && images.medium_image_url.trim()) ||
      (typeof images?.small_image_url === 'string' && images.small_image_url.trim()) ||
      (typeof images?.image_url === 'string' && images.image_url.trim()) ||
      (rawYoutubeId ? `https://img.youtube.com/vi/${encodeURIComponent(rawYoutubeId)}/hqdefault.jpg` : undefined);

    results.push({
      id: rawYoutubeId ? `mal-${rawYoutubeId}` : `mal-promo-${idx}`,
      key: rawYoutubeId || undefined,
      site: rawYoutubeId ? 'YouTube' : undefined,
      title,
      type: inferVideoTypeFromTitle(title),
      official: true,
      thumbnailUrl: thumb,
      url: watchUrl,
    });
  }

  return results;
}

/**
 * Merges every trailer across multiple sources (TMDB, Jikan/MAL, AniList, season fallbacks)
 * with zero count cap, deduplicating by YouTube video ID or normalized URL while enriching
 * missing metadata from duplicates.
 */
export function mergeUniqueTrailers(
  ...sources: Array<TrailerItem[] | undefined | null>
): TrailerItem[] {
  const byKey = new Map<string, TrailerItem>();
  const orderedKeys: string[] = [];

  for (const list of sources) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || !item.url?.trim()) continue;
      const ytId =
        (item.key && extractYouTubeVideoId(item.key)) ||
        extractYouTubeVideoId(item.url);
      const dedupeKey = ytId
        ? `yt:${ytId}`
        : `url:${normalizeUrlKey(item.url) || item.id}`;

      const normalized: TrailerItem = {
        ...item,
        key: ytId || item.key,
        site: ytId ? item.site || 'YouTube' : item.site,
        url: ytId
          ? `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}`
          : item.url.trim(),
        thumbnailUrl: item.thumbnailUrl || undefined,
      };

      const existing = byKey.get(dedupeKey);
      if (!existing) {
        byKey.set(dedupeKey, normalized);
        orderedKeys.push(dedupeKey);
      } else {
        byKey.set(dedupeKey, {
          ...existing,
          title: existing.title || normalized.title,
          type: existing.type || normalized.type,
          duration: existing.duration || normalized.duration,
          publishedAt: existing.publishedAt || normalized.publishedAt,
          official: existing.official ?? normalized.official,
          thumbnailUrl: existing.thumbnailUrl || normalized.thumbnailUrl,
        });
      }
    }
  }

  return orderedKeys.map((k) => {
    const entry = byKey.get(k)!;
    return entry.thumbnailUrl || !entry.key
      ? entry
      : {
          ...entry,
          thumbnailUrl: `https://img.youtube.com/vi/${encodeURIComponent(entry.key)}/hqdefault.jpg`,
        };
  });
}
