import type {
  AnimeEntry,
  CastMember,
  ExternalLinkItem,
  SeasonData,
  TrailerItem,
} from '../data/mockData';
import type { AioMetaData } from '../api/aioMeta';
import { buildSeasonsFromAioVideos, resolveDetailHeroMedia } from './aioMetaMapper';

export interface ActiveSeasonMedia {
  effectiveAnimeId: string;
  title: string;
  subtitle?: string;
  description: string;
  posterUrl?: string;
  heroImageUrl?: string;
  logoUrl: string;
  releaseYear: string;
  season?: string;
  status?: string;
  totalEpisodes?: number;
  episodeDurationMinutes: number;
  genres: string[];
  studio: string;
  source?: string;
  rating: string;
  rawFormat?: string;
  contentAdvisories?: string[];
  externalLinks?: ExternalLinkItem[];
  writer?: string;
  director?: string;
  averageScore?: number;
  cast: CastMember[];
  trailers?: TrailerItem[];
  hasAioVideos: boolean;
  usingParentLogoFallback: boolean;
}

function normalizeTitleKey(value?: string | null): string {
  return (value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isNumberedSeasonTitle(title: string): boolean {
  const clean = title.trim();
  if (!clean) return false;
  return (
    /\bseason\s*(?:\d+|two|three|four|five|final)\b/i.test(clean) ||
    /\b(?:2nd|3rd|[4-9]th|1\dth|second|third|fourth|fifth|final)\s+season\b/i.test(clean) ||
    /\b(?:part|cour)\s*\d+\b/i.test(clean) ||
    /\s+(?:II|III|IV|V)$/i.test(clean)
  );
}

export function isDuplicateParentAioMeta(params: {
  sequelTitle: string;
  baseTitle: string;
  baseAioMeta?: AioMetaData | null;
  sequelAioMeta?: AioMetaData | null;
}): boolean {
  const { sequelTitle, baseTitle, baseAioMeta, sequelAioMeta } = params;
  if (!sequelAioMeta) return false;

  if (
    baseAioMeta?.background &&
    sequelAioMeta.background &&
    sequelAioMeta.background === baseAioMeta.background
  ) {
    return true;
  }

  if (
    baseAioMeta?.poster &&
    sequelAioMeta.poster &&
    sequelAioMeta.poster === baseAioMeta.poster
  ) {
    return true;
  }

  if (
    baseAioMeta?.logo &&
    sequelAioMeta.logo &&
    sequelAioMeta.logo === baseAioMeta.logo
  ) {
    return true;
  }

  const metaName = normalizeTitleKey(sequelAioMeta.name);
  const cleanBase = normalizeTitleKey(baseAioMeta?.name || baseTitle);
  const cleanSequel = normalizeTitleKey(sequelTitle);

  if (
    metaName &&
    cleanBase &&
    cleanSequel &&
    metaName === cleanBase &&
    metaName !== cleanSequel
  ) {
    return true;
  }

  return false;
}

export function mergeDetailSeasons(params: {
  baseAnime: AnimeEntry;
  baseAioMeta?: AioMetaData | null;
  aioSeasons: SeasonData[];
  sequelChain: AnimeEntry[];
  seasonAioMetaMap?: Record<string, AioMetaData | null>;
}): SeasonData[] {
  const {
    baseAnime,
    baseAioMeta,
    aioSeasons,
    sequelChain,
    seasonAioMetaMap = {},
  } = params;

  const fallbackDuration = `${baseAnime.episodeDurationMinutes || 24}m`;
  const basePoster = baseAioMeta?.poster || baseAnime.posterUrl;
  const baseBackdrop =
    baseAioMeta?.background ||
    baseAioMeta?.poster ||
    baseAnime.bannerImage ||
    baseAnime.heroUrl ||
    baseAnime.posterUrl;
  const parentLogo = baseAioMeta?.logo || baseAnime.logoUrl || '';

  const pregroupedSequelSeasons = (baseAnime.seasons ?? []).filter(
    (s) => Boolean((s.id || s.animeId) && (s.id || s.animeId) !== baseAnime.id)
  );

  // If fetchSequelChain found multiple sequel entries (e.g., Black Clover -> Season 2, Clannad -> After Story)
  if (sequelChain.length > 1) {
    const merged: SeasonData[] = sequelChain.map((entry, idx) => {
      const seasonNumber = idx + 1;
      const isPrimary = entry.id === baseAnime.id;
      const rawEntryAioMeta = isPrimary
        ? baseAioMeta
        : (seasonAioMetaMap[entry.id] ?? null);

      const duplicateParentMeta =
        !isPrimary &&
        isDuplicateParentAioMeta({
          sequelTitle: entry.title,
          baseTitle: baseAnime.title,
          baseAioMeta,
          sequelAioMeta: rawEntryAioMeta,
        });

      const entryAioMeta = duplicateParentMeta ? null : rawEntryAioMeta;
      const matchingAioSeason = aioSeasons.find(
        (s) => s.seasonNumber === seasonNumber
      );

      let episodes = (entry.seasons ?? [])[0]?.episodes ?? [];
      if (isPrimary && matchingAioSeason && matchingAioSeason.episodes.length > 0) {
        episodes = matchingAioSeason.episodes;
      } else if (!isPrimary && entryAioMeta && entryAioMeta.videos.length > 0) {
        const seqAioSeasons = buildSeasonsFromAioVideos(
          entryAioMeta.videos,
          entry.artTheme,
          `${entry.episodeDurationMinutes || baseAnime.episodeDurationMinutes || 24}m`,
          entryAioMeta.background ||
            entryAioMeta.poster ||
            entry.bannerImage ||
            entry.heroUrl ||
            entry.posterUrl
        );
        const preferred =
          seqAioSeasons.find((s) => s.seasonNumber === 1) ?? seqAioSeasons[0];
        if (preferred && preferred.episodes.length > 0) {
          episodes = preferred.episodes;
        }
      } else if (
        !isPrimary &&
        matchingAioSeason &&
        matchingAioSeason.episodes.length > 0
      ) {
        episodes = matchingAioSeason.episodes;
      }

      const posterUrl =
        entryAioMeta?.poster ||
        entry.posterUrl ||
        matchingAioSeason?.posterUrl ||
        basePoster;

      const sequelBackdrop =
        entry.bannerImage ||
        entry.heroUrl ||
        (!isPrimary ? matchingAioSeason?.episodes[0]?.imageUrl : undefined) ||
        entry.posterUrl;

      const heroImageUrl =
        entryAioMeta?.background ||
        entryAioMeta?.poster ||
        sequelBackdrop ||
        matchingAioSeason?.heroImageUrl ||
        baseBackdrop;

      const seqLogo = entryAioMeta?.logo || entry.logoUrl;
      const logoUrl = isPrimary
        ? parentLogo
        : seqLogo && seqLogo !== parentLogo
          ? seqLogo
          : '';

      return {
        id: entry.id,
        seasonNumber,
        label: `Season ${seasonNumber}`,
        episodes,
        animeId: entry.id,
        title: entryAioMeta?.name?.trim() || entry.title,
        synopsis: entryAioMeta?.description?.trim() || entry.synopsis,
        posterUrl,
        heroImageUrl,
        logoUrl,
      };
    });

    // Include any remaining AIO-only seasons (e.g. Specials or extra seasons)
    for (const aioSeason of aioSeasons) {
      if (
        aioSeason.seasonNumber === 0 ||
        aioSeason.seasonNumber > merged.length
      ) {
        merged.push({
          ...aioSeason,
          id: aioSeason.id || baseAnime.id,
          animeId: aioSeason.animeId || baseAnime.id,
          posterUrl: aioSeason.posterUrl || basePoster,
          heroImageUrl:
            aioSeason.heroImageUrl ||
            aioSeason.episodes[0]?.imageUrl ||
            baseBackdrop,
          logoUrl: aioSeason.logoUrl ?? parentLogo,
        });
      }
    }

    return merged;
  }

  // Fallback before fetchSequelChain completes if Search already grouped sequels
  if (pregroupedSequelSeasons.length > 0) {
    const primarySeason = (baseAnime.seasons ?? [])[0];
    const firstAioSeason = aioSeasons.find((s) => s.seasonNumber === 1);
    const enrichedFirst: SeasonData = {
      ...(primarySeason ?? { seasonNumber: 1, label: 'Season 1', episodes: [] }),
      id: baseAnime.id,
      seasonNumber: 1,
      label: primarySeason?.label || 'Season 1',
      episodes: firstAioSeason?.episodes ?? primarySeason?.episodes ?? [],
      animeId: baseAnime.id,
      title: baseAioMeta?.name?.trim() || primarySeason?.title || baseAnime.title,
      synopsis:
        baseAioMeta?.description?.trim() ||
        primarySeason?.synopsis ||
        baseAnime.synopsis,
      posterUrl: basePoster || primarySeason?.posterUrl,
      heroImageUrl: baseBackdrop || primarySeason?.heroImageUrl,
      logoUrl: parentLogo || primarySeason?.logoUrl || '',
    };

    const rest = (baseAnime.seasons ?? []).slice(1).map((s, idx) => {
      const sId = s.id || s.animeId || baseAnime.id;
      return {
        ...s,
        id: sId,
        animeId: sId,
        seasonNumber: s.seasonNumber || idx + 2,
        label: s.label || `Season ${idx + 2}`,
        posterUrl: s.posterUrl || basePoster,
        heroImageUrl: s.heroImageUrl || s.posterUrl || baseBackdrop,
        logoUrl: s.logoUrl || parentLogo,
      };
    });

    return [enrichedFirst, ...rest];
  }

  // Multi-season AIO Meta under a single AniList series ID
  if (aioSeasons.length > 0) {
    return aioSeasons.map((season) => {
      const episodeArt = season.episodes.find((ep) => Boolean(ep.imageUrl))?.imageUrl;
      const isSeasonOne = season.seasonNumber === 1;
      return {
        ...season,
        id: season.id || baseAnime.id,
        animeId: season.animeId || baseAnime.id,
        title: season.title || baseAioMeta?.name?.trim() || baseAnime.title,
        synopsis:
          season.synopsis ||
          baseAioMeta?.description?.trim() ||
          baseAnime.synopsis,
        posterUrl: season.posterUrl || basePoster,
        heroImageUrl: isSeasonOne
          ? baseBackdrop
          : season.heroImageUrl || episodeArt || baseBackdrop,
        logoUrl: season.logoUrl ?? parentLogo,
      };
    });
  }

  // Default fallback to baseAnime.seasons
  if ((baseAnime.seasons ?? []).length > 0) {
    return (baseAnime.seasons ?? []).map((season, idx) => {
      const sId = season.id || season.animeId || baseAnime.id;
      return {
        ...season,
        id: sId,
        animeId: sId,
        title: season.title || baseAnime.title,
        synopsis: season.synopsis || baseAnime.synopsis,
        posterUrl: season.posterUrl || basePoster,
        heroImageUrl:
          season.heroImageUrl ||
          (idx === 0 ? baseBackdrop : season.episodes[0]?.imageUrl || baseBackdrop),
        logoUrl: season.logoUrl ?? parentLogo,
      };
    });
  }

  return [
    {
      id: baseAnime.id,
      seasonNumber: 1,
      label: baseAnime.mediaFormat === 'MOVIE' ? 'Feature Film' : 'Season 1',
      episodes: [
        {
          number: 1,
          title: baseAnime.title,
          duration: fallbackDuration,
          description: baseAnime.synopsis,
          imageUrl: baseBackdrop,
          artTheme: baseAnime.artTheme,
        },
      ],
      animeId: baseAnime.id,
      title: baseAnime.title,
      synopsis: baseAnime.synopsis,
      posterUrl: basePoster,
      heroImageUrl: baseBackdrop,
      logoUrl: parentLogo,
    },
  ];
}

export function resolveActiveSeasonMedia(params: {
  baseAnime: AnimeEntry;
  baseAioMeta?: AioMetaData | null;
  currentSeason?: SeasonData;
  sequelChain: AnimeEntry[];
  seasonAioMetaMap?: Record<string, AioMetaData | null>;
  backgroundFailed?: boolean;
  logoFailed?: boolean;
}): ActiveSeasonMedia {
  const {
    baseAnime,
    baseAioMeta,
    currentSeason,
    sequelChain,
    seasonAioMetaMap = {},
    backgroundFailed = false,
    logoFailed = false,
  } = params;

  const targetId = currentSeason?.id || currentSeason?.animeId || baseAnime.id;
  const isBaseSeries = targetId === baseAnime.id;

  const seasonAnime =
    sequelChain.find((entry) => entry.id === targetId) ?? baseAnime;
  const rawTargetAioMeta = isBaseSeries
    ? baseAioMeta
    : (seasonAioMetaMap[targetId] ?? null);

  const duplicateParentMeta =
    !isBaseSeries &&
    isDuplicateParentAioMeta({
      sequelTitle: currentSeason?.title || seasonAnime.title,
      baseTitle: baseAnime.title,
      baseAioMeta,
      sequelAioMeta: rawTargetAioMeta,
    });

  const targetAioMeta = duplicateParentMeta ? null : rawTargetAioMeta;

  const parentBackdrop =
    baseAioMeta?.background ||
    baseAioMeta?.poster ||
    baseAnime.bannerImage ||
    baseAnime.heroUrl ||
    baseAnime.posterUrl;
  const parentPoster = baseAioMeta?.poster || baseAnime.posterUrl;
  const parentLogo = baseAioMeta?.logo || baseAnime.logoUrl || '';

  const fallbackBackdrop = !backgroundFailed
    ? currentSeason?.heroImageUrl ||
      seasonAnime.bannerImage ||
      seasonAnime.heroUrl ||
      seasonAnime.posterUrl ||
      parentBackdrop
    : currentSeason?.posterUrl || seasonAnime.posterUrl || parentPoster;

  const fallbackPoster =
    currentSeason?.posterUrl || seasonAnime.posterUrl || parentPoster;

  const resolvedTitleForFallback = currentSeason?.title || seasonAnime.title;
  const targetLogoCandidate = targetAioMeta?.logo || seasonAnime.logoUrl || (isBaseSeries ? parentLogo : '');
  const hasUniqueSeasonLogo = Boolean(
    targetLogoCandidate && (!isBaseSeries ? targetLogoCandidate !== parentLogo : true)
  );
  const fallbackLogo = isBaseSeries ? parentLogo : (hasUniqueSeasonLogo ? targetLogoCandidate : '');

  const resolved = resolveDetailHeroMedia({
    aioMeta: targetAioMeta,
    backgroundFailed,
    logoFailed,
    fallbackBackdrop,
    fallbackPoster,
    fallbackLogo,
    fallbackTitle: resolvedTitleForFallback,
    fallbackDescription: currentSeason?.synopsis || seasonAnime.synopsis,
  });

  const finalLogoUrl = isBaseSeries
    ? resolved.logoUrl
    : hasUniqueSeasonLogo && resolved.logoUrl !== parentLogo
      ? resolved.logoUrl
      : '';

  const usingParentLogoFallback = false;

  // If viewing a multi-season single-ID series on Season 2+, prefer season artwork when distinct
  const heroImageUrl =
    isBaseSeries && currentSeason && currentSeason.seasonNumber > 1 && !backgroundFailed
      ? currentSeason.heroImageUrl || resolved.heroImageUrl || parentBackdrop
      : resolved.heroImageUrl || parentBackdrop;

  const posterUrl =
    isBaseSeries && currentSeason && currentSeason.seasonNumber > 1
      ? currentSeason.posterUrl || resolved.posterUrl || parentPoster
      : resolved.posterUrl || parentPoster;

  const genres =
    targetAioMeta?.genres && targetAioMeta.genres.length > 0
      ? targetAioMeta.genres
      : seasonAnime.genres.length > 0
        ? seasonAnime.genres
        : baseAnime.genres;

  const cast =
    seasonAnime.cast && seasonAnime.cast.length > 0
      ? seasonAnime.cast
      : baseAnime.cast;

  const trailers =
    seasonAnime.trailers && seasonAnime.trailers.length > 0
      ? seasonAnime.trailers
      : baseAnime.trailers;

  const externalLinks =
    seasonAnime.externalLinks && seasonAnime.externalLinks.length > 0
      ? seasonAnime.externalLinks
      : baseAnime.externalLinks;

  const hasAioVideos = isBaseSeries
    ? Boolean(baseAioMeta?.videos && baseAioMeta.videos.length > 0)
    : Boolean(targetAioMeta?.videos && targetAioMeta.videos.length > 0) ||
      Boolean(
        baseAioMeta?.videos?.some(
          (v) => v.season === (currentSeason?.seasonNumber ?? 1)
        )
      );

  return {
    effectiveAnimeId: seasonAnime.id,
    title: resolved.title,
    subtitle: seasonAnime.subtitle || baseAnime.subtitle,
    description: resolved.description,
    posterUrl,
    heroImageUrl,
    logoUrl: finalLogoUrl,
    releaseYear: seasonAnime.releaseYear || baseAnime.releaseYear,
    season: seasonAnime.season || baseAnime.season,
    status: seasonAnime.status || baseAnime.status,
    totalEpisodes:
      currentSeason && currentSeason.episodes.length > 0
        ? Math.max(
            seasonAnime.totalEpisodes ?? 0,
            currentSeason.episodes.length
          )
        : seasonAnime.totalEpisodes,
    episodeDurationMinutes:
      seasonAnime.episodeDurationMinutes || baseAnime.episodeDurationMinutes || 24,
    genres,
    studio: seasonAnime.studio || baseAnime.studio,
    source: seasonAnime.source || baseAnime.source,
    rating: seasonAnime.rating || baseAnime.rating,
    rawFormat: seasonAnime.rawFormat || baseAnime.rawFormat,
    contentAdvisories:
      seasonAnime.contentAdvisories ?? baseAnime.contentAdvisories,
    externalLinks,
    writer: seasonAnime.writer || baseAnime.writer,
    director: seasonAnime.director || baseAnime.director,
    averageScore: seasonAnime.averageScore ?? baseAnime.averageScore,
    cast: cast ?? [],
    trailers,
    hasAioVideos,
    usingParentLogoFallback,
  };
}
