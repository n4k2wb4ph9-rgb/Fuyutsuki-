import type { ArtTheme, SeasonData } from '../data/mockData';
import type { AioMetaData, AioMetaVideo } from '../api/aioMeta';
import { isAnikuraArtworkUrl } from '../services/anikuraCatalog';

export function formatAioRuntime(
  runtime?: string | null,
  fallbackDuration = '24m'
): string {
  if (!runtime) return fallbackDuration;
  const trimmed = runtime.trim();
  if (!trimmed) return fallbackDuration;
  const minMatch = /^(\d+)\s*min(?:s|utes?)?$/i.exec(trimmed);
  if (minMatch) return `${minMatch[1]}m`;
  return trimmed;
}

export function buildSeasonsFromAioVideos(
  videos: AioMetaVideo[],
  artTheme: ArtTheme,
  fallbackDuration = '24m',
  fallbackBackdrop?: string
): SeasonData[] {
  if (!Array.isArray(videos) || videos.length === 0) return [];

  const grouped = new Map<number, AioMetaVideo[]>();
  for (const video of videos) {
    const seasonNumber = Number.isFinite(video.season) ? Math.trunc(video.season) : 1;
    const list = grouped.get(seasonNumber) ?? [];
    list.push(video);
    grouped.set(seasonNumber, list);
  }

  const orderedSeasonNumbers = Array.from(grouped.keys()).sort((a, b) => {
    if (a === 0 && b !== 0) return 1;
    if (b === 0 && a !== 0) return -1;
    return a - b;
  });

  return orderedSeasonNumbers.map((seasonNumber) => {
    const items = [...(grouped.get(seasonNumber) ?? [])].sort(
      (a, b) => a.episode - b.episode
    );
    return {
      seasonNumber,
      label: seasonNumber === 0 ? 'Specials' : `Season ${seasonNumber}`,
      episodes: items.map((video, idx) => {
        const epNum =
          Number.isFinite(video.episode) && video.episode > 0
            ? Math.trunc(video.episode)
            : idx + 1;
        return {
          number: epNum,
          title: video.title?.trim() || `Episode ${epNum}`,
          duration: formatAioRuntime(video.runtime, fallbackDuration),
          description: video.overview?.trim() || '',
          imageUrl: video.thumbnail || fallbackBackdrop || undefined,
          artTheme,
        };
      }),
    };
  });
}

export function resolveDetailHeroMedia(params: {
  aioMeta?: AioMetaData | null;
  backgroundFailed?: boolean;
  logoFailed?: boolean;
  primaryBanner?: string;
  primaryPoster?: string;
  primaryTitle?: string;
  primaryDescription?: string;
  fallbackBackdrop?: string;
  fallbackPoster?: string;
  fallbackLogo?: string;
  fallbackTitle: string;
  fallbackDescription: string;
}) {
  const title = params.primaryTitle?.trim() || params.aioMeta?.name?.trim() || params.fallbackTitle;
  const description =
    params.primaryDescription?.trim() || params.aioMeta?.description?.trim() || params.fallbackDescription;
  const posterUrl = params.primaryPoster || params.aioMeta?.poster || params.fallbackPoster || undefined;

  // Primary hero: TMDB via AIO Metadata background, then any resolved wide banner.
  const candidates = !params.backgroundFailed
    ? [
        params.aioMeta?.background,
        params.primaryBanner,
        params.fallbackBackdrop,
      ]
    : [];
  const heroImageUrl =
    candidates.find((url) => Boolean(url && String(url).trim())) || undefined;

  // Prefer AIO metadata logos only; stale catalog logos can belong to another
  // season/title and should not be resurrected when metadata has no logo.
  const logoUrl = !params.logoFailed ? params.aioMeta?.logo || '' : '';

  return {
    title,
    description,
    posterUrl,
    heroImageUrl,
    logoUrl,
  };
}
