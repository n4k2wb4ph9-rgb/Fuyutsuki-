import type {
  AnimeEntry,
  CastMember,
  ExternalLinkItem,
  SeasonData,
  TrailerItem,
} from '../types/anime';
import type { AioMetaData } from '../api/aioMeta';
import { isAnikuraArtworkUrl } from '../services/anikuraCatalog';
import { buildSeasonsFromAioVideos, resolveDetailHeroMedia } from './aioMetaMapper';
import { parseSeasonDescriptor } from './seasonNumber';

function firstWideArtwork(
  candidates: Array<string | null | undefined>,
  posterCandidates: Array<string | null | undefined> = []
): string | undefined {
  const posters = new Set(
    posterCandidates.filter((value): value is string => typeof value === 'string' && Boolean(value.trim()))
  );
  // Accept TMDB/AIO/AniList/Anikura wide art — only exclude known poster URLs.
  return candidates.find(
    (value): value is string =>
      typeof value === 'string' &&
      Boolean(value.trim()) &&
      !posters.has(value)
  );
}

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
  const basePoster = baseAnime.anikuraPoster || baseAioMeta?.poster || baseAnime.posterUrl;
  const baseBackdrop = firstWideArtwork(
    [baseAioMeta?.background, baseAnime.anikuraBanner, baseAnime.bannerImage, baseAnime.heroUrl],
    [baseAnime.anikuraPoster, baseAioMeta?.poster, baseAnime.posterUrl]
  );
  const parentLogo = baseAioMeta?.logo || baseAnime.logoUrl || '';

  const pregroupedSequelSeasons = (baseAnime.seasons ?? []).filter(
    (s) => Boolean((s.id || s.animeId) && (s.id || s.animeId) !== baseAnime.id)
  );

  // If fetchSequelChain found multiple sequel entries (e.g., Black Clover -> Season 2, Clannad -> After Story)
  if (sequelChain.length > 1) {
    const merged: SeasonData[] = sequelChain.map((entry, idx) => {
      const isPrimary = entry.id === baseAnime.id;
      const descriptor = parseSeasonDescriptor(entry.title, idx + 1, entry.rawFormat);
      const seasonNumber = isPrimary ? 1 : descriptor.seasonNumber;
      const seasonLabel = isPrimary
        ? (baseAnime.mediaFormat === 'MOVIE' ? 'Feature Film' : 'Season 1')
        : descriptor.label;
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

      const entryAnikuraEpisodes = entry.anikuraEpisodes
        ? (entry.seasons ?? []).find((season) => season.seasonNumber === 1)?.episodes
        : undefined;
      let episodes = entryAnikuraEpisodes ??
        (entry.seasons ?? []).find((season) => season.seasonNumber === 1)?.episodes ?? [];
      if (isPrimary && matchingAioSeason && matchingAioSeason.episodes.length > 0) {
        episodes = entryAnikuraEpisodes?.length ? entryAnikuraEpisodes : matchingAioSeason.episodes;
      } else if (!isPrimary && entryAioMeta && entryAioMeta.videos.length > 0) {
        const seqAioSeasons = buildSeasonsFromAioVideos(
          entryAioMeta.videos,
          entry.artTheme,
          `${entry.episodeDurationMinutes || baseAnime.episodeDurationMinutes || 24}m`,
          entry.anikuraBanner ||
            entryAioMeta.background ||
            entry.bannerImage ||
            entry.heroUrl
        );
        const preferred =
          seqAioSeasons.find((s) => s.seasonNumber === 1) ??
          seqAioSeasons.find((s) => s.seasonNumber > 0);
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
        entry.anikuraPoster ||
        entryAioMeta?.poster ||
        entry.posterUrl ||
        matchingAioSeason?.posterUrl ||
        (isPrimary ? basePoster : undefined);

      const posterCandidates = [entry.anikuraPoster, entryAioMeta?.poster, entry.posterUrl];
      const sequelBackdrop = firstWideArtwork(
        [entryAioMeta?.background, entry.anikuraBanner, entry.bannerImage, entry.heroUrl],
        posterCandidates
      );

      const heroImageUrl = firstWideArtwork(
        [
          entryAioMeta?.background,
          entry.anikuraBanner,
          entry.bannerImage,
          entry.heroUrl,
          ...(isPrimary ? [baseAioMeta?.background, baseAnime.anikuraBanner, baseBackdrop] : []),
        ],
        [...posterCandidates, matchingAioSeason?.posterUrl, baseAnime.anikuraPoster, baseAioMeta?.poster, baseAnime.posterUrl]
      );

      const seqLogo = entryAioMeta?.logo || entry.logoUrl;
      const logoUrl = isPrimary
        ? parentLogo
        : seqLogo && seqLogo !== parentLogo
          ? seqLogo
          : '';

      return {
        id: entry.id,
        seasonNumber,
        label: seasonLabel,
        episodes,
        animeId: entry.id,
        anilistId: entry.anilistId || Number(entry.id) || undefined,
        malId: entry.malId,
        tmdbId: entry.tmdbId,
        format: entry.rawFormat,
        isSpecials: !isPrimary && descriptor.isSpecials,
        title: entryAioMeta?.name?.trim() || entry.title,
        synopsis: entryAioMeta?.description?.trim() || entry.synopsis,
        posterUrl,
        heroImageUrl,
        logoUrl,
      };
    });

    // Include any remaining AIO-only seasons (e.g. Specials or extra seasons)
    for (const aioSeason of aioSeasons) {
      if (!merged.some((season) => season.seasonNumber === aioSeason.seasonNumber)) {
        merged.push({
          ...aioSeason,
          id: aioSeason.id || baseAnime.id,
          animeId: aioSeason.animeId || baseAnime.id,
          title: aioSeason.title || (aioSeason.seasonNumber === 0
            ? `${baseAnime.title} Specials`
            : aioSeason.seasonNumber > 1 ? `${baseAnime.title} Season ${aioSeason.seasonNumber}` : baseAnime.title),
          posterUrl: aioSeason.posterUrl || (aioSeason.seasonNumber === 1 ? basePoster : undefined),
          heroImageUrl: aioSeason.heroImageUrl || (aioSeason.seasonNumber === 1 ? baseBackdrop : undefined),
          logoUrl: aioSeason.logoUrl ?? (aioSeason.seasonNumber === 1 ? parentLogo : ''),
          isSpecials: aioSeason.seasonNumber === 0 || aioSeason.isSpecials,
        });
      }
    }

    return merged;
  }

  // Fallback before fetchSequelChain completes if Search already grouped sequels
  if (pregroupedSequelSeasons.length > 0) {
    const primarySeason =
      (baseAnime.seasons ?? []).find((season) => season.seasonNumber === 1) ??
      (baseAnime.seasons ?? []).find((season) => season.seasonNumber > 0);
    const firstAioSeason = aioSeasons.find((s) => s.seasonNumber === 1);
    const enrichedFirst: SeasonData = {
      ...(primarySeason ?? { seasonNumber: 1, label: 'Season 1', episodes: [] }),
      id: baseAnime.id,
      seasonNumber: 1,
      label: primarySeason?.label || 'Season 1',
      episodes: baseAnime.anikuraEpisodes
        ? primarySeason?.episodes ?? []
        : firstAioSeason?.episodes ?? primarySeason?.episodes ?? [],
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
        posterUrl: s.posterUrl || (s.seasonNumber === 1 ? basePoster : undefined),
        heroImageUrl: s.heroImageUrl || (s.seasonNumber === 1 ? baseBackdrop : undefined),
        logoUrl: s.logoUrl || (s.seasonNumber === 1 ? parentLogo : ''),
        isSpecials: s.seasonNumber === 0 || s.isSpecials,
      };
    });

    return [enrichedFirst, ...rest];
  }

  // Multi-season AIO Meta under a single AniList series ID
  if (aioSeasons.length > 0) {
    return aioSeasons.map((season) => {
      const isSeasonOne = season.seasonNumber === 1;
      return {
        ...season,
        episodes:
          season.seasonNumber === 1 && baseAnime.anikuraEpisodes
            ? (baseAnime.seasons ?? []).find((item) => item.seasonNumber === 1)?.episodes ?? season.episodes
            : season.episodes,
        id: season.id || baseAnime.id,
        animeId: season.animeId || baseAnime.id,
        title: season.title || (season.seasonNumber === 0
          ? `${baseAnime.title} Specials`
          : season.seasonNumber > 1 ? `${baseAnime.title} Season ${season.seasonNumber}` : baseAioMeta?.name?.trim() || baseAnime.title),
        synopsis:
          season.synopsis ||
          baseAioMeta?.description?.trim() ||
          baseAnime.synopsis,
        posterUrl: season.posterUrl || (isSeasonOne ? basePoster : undefined),
        heroImageUrl: isSeasonOne
          ? (season.heroImageUrl || baseBackdrop)
          : season.heroImageUrl,
        logoUrl: season.logoUrl ?? (isSeasonOne ? parentLogo : ''),
        isSpecials: season.seasonNumber === 0 || season.isSpecials,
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
        title: season.title || (season.seasonNumber === 0
          ? `${baseAnime.title} Specials`
          : season.seasonNumber > 1 ? `${baseAnime.title} Season ${season.seasonNumber}` : baseAnime.title),
        synopsis: season.synopsis || baseAnime.synopsis,
        posterUrl: season.posterUrl || (season.seasonNumber === 1 ? basePoster : undefined),
        heroImageUrl: season.heroImageUrl || (season.seasonNumber === 1 ? baseBackdrop : undefined),
        logoUrl: season.logoUrl ?? (season.seasonNumber === 1 ? parentLogo : ''),
        isSpecials: season.seasonNumber === 0 || season.isSpecials,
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
  const isSpecialsSeason = Boolean(currentSeason?.isSpecials || currentSeason?.seasonNumber === 0);
  const isBaseSeries = targetId === baseAnime.id &&
    !isSpecialsSeason &&
    (!currentSeason || currentSeason.seasonNumber === 1);
  const allowSeasonAnimeArtwork = targetId !== baseAnime.id || isBaseSeries;

  const seasonAnime =
    sequelChain.find((entry) => entry.id === targetId) ?? baseAnime;
  // A sequel or Specials entry must never inherit the parent season's imagery.
  const allowParentArtworkFallback = isBaseSeries;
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

  const parentBackdrop = firstWideArtwork(
    [baseAnime.anikuraBanner],
    [baseAnime.anikuraPoster, baseAioMeta?.poster, baseAnime.posterUrl]
  );
  const parentPoster =
    baseAnime.anikuraPoster || baseAioMeta?.poster || baseAnime.posterUrl;
  const parentLogo = baseAioMeta?.logo || baseAnime.logoUrl || '';

  // TMDB/AIO Metadata background is the primary detail hero source.
  const aioBackground = targetAioMeta?.background || (isBaseSeries ? baseAioMeta?.background : undefined);
  const primaryBanner =
    currentSeason?.heroImageUrl ||
    (!isSpecialsSeason && allowSeasonAnimeArtwork ? seasonAnime.anikuraBanner : undefined) ||
    (!isSpecialsSeason && allowSeasonAnimeArtwork ? seasonAnime.bannerImage : undefined) ||
    aioBackground ||
    (isBaseSeries ? baseAnime.anikuraBanner : undefined) ||
    (isBaseSeries ? baseAnime.bannerImage : undefined) ||
    (isBaseSeries ? parentBackdrop : undefined);
  const displayedPrimaryBackdrop = primaryBanner;
  const fallbackBackdrop = firstWideArtwork(
    [
      ...(isSpecialsSeason || !allowSeasonAnimeArtwork
        ? []
        : [seasonAnime.anikuraBanner, seasonAnime.bannerImage, seasonAnime.heroUrl]),
      aioBackground,
      ...(allowParentArtworkFallback
        ? [baseAnime.anikuraBanner, baseAnime.bannerImage, parentBackdrop, baseAnime.heroUrl]
        : []),
    ].filter((candidate) => !backgroundFailed || candidate !== displayedPrimaryBackdrop),
    [
      currentSeason?.posterUrl,
      ...(allowSeasonAnimeArtwork ? [seasonAnime.anikuraPoster, seasonAnime.posterUrl] : []),
      ...(allowParentArtworkFallback ? [baseAnime.anikuraPoster, baseAnime.posterUrl, baseAioMeta?.poster] : []),
      targetAioMeta?.poster,
    ]
  );

  const fallbackPoster =
    currentSeason?.posterUrl ||
    (!isSpecialsSeason && allowSeasonAnimeArtwork ? seasonAnime.anikuraPoster : undefined) ||
    (!isSpecialsSeason && allowSeasonAnimeArtwork ? seasonAnime.posterUrl : undefined) ||
    (isBaseSeries ? parentPoster : undefined);

  const resolvedTitleForFallback = currentSeason?.title || seasonAnime.title;
  const targetLogoCandidate = targetAioMeta?.logo || currentSeason?.logoUrl ||
    (!isSpecialsSeason && allowSeasonAnimeArtwork ? seasonAnime.logoUrl : '') ||
    (isBaseSeries ? parentLogo : '');
  const hasUniqueSeasonLogo = Boolean(
    targetLogoCandidate && (!isBaseSeries ? targetLogoCandidate !== parentLogo : true)
  );
  const fallbackLogo = isBaseSeries ? parentLogo : (hasUniqueSeasonLogo ? targetLogoCandidate : '');

  const resolved = resolveDetailHeroMedia({
    aioMeta: targetAioMeta,
    backgroundFailed,
    logoFailed,
    primaryBanner,
    primaryPoster: isSpecialsSeason || !allowSeasonAnimeArtwork ? undefined : seasonAnime.anikuraPoster,
    primaryTitle: resolvedTitleForFallback,
    primaryDescription: currentSeason?.synopsis || seasonAnime.synopsis,
    fallbackBackdrop,
    fallbackPoster,
    fallbackLogo,
    fallbackTitle: resolvedTitleForFallback,
    fallbackDescription: currentSeason?.synopsis || seasonAnime.synopsis,
  });

  const finalLogoUrl = logoFailed
    ? ''
    : isBaseSeries
      ? (resolved.logoUrl || parentLogo)
      : hasUniqueSeasonLogo && targetLogoCandidate !== parentLogo
        ? targetLogoCandidate
        : '';

  const usingParentLogoFallback = false;

  const heroImageUrl =
    resolved.heroImageUrl || (isBaseSeries && !backgroundFailed ? parentBackdrop : undefined);

  const posterUrl =
    currentSeason?.posterUrl || resolved.posterUrl || (isBaseSeries ? parentPoster : undefined);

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
