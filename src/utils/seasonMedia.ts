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
  externalRatings?: AnimeEntry['externalRatings'];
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

function isMovieFormat(format?: string | null): boolean {
  return (format ?? '').trim().toUpperCase() === 'MOVIE';
}

function isSpecialFormat(format?: string | null): boolean {
  return ['SPECIAL', 'OVA', 'OAD', 'ONA'].includes((format ?? '').trim().toUpperCase());
}

function groupSpecialSeasonEntries(seasons: SeasonData[], baseTitle: string): SeasonData[] {
  const regular: SeasonData[] = [];
  const specials: SeasonData[] = [];
  let nextRegularNumber = 1;

  for (const season of seasons) {
    if (isMovieFormat(season.format)) continue;
    if (season.isSpecials || season.seasonNumber === 0 || isSpecialFormat(season.format)) {
      specials.push({ ...season, seasonNumber: 0, label: 'Specials', isSpecials: true });
      continue;
    }
    const number = Number.isInteger(season.seasonNumber) && season.seasonNumber > 0
      ? season.seasonNumber
      : nextRegularNumber;
    nextRegularNumber = Math.max(nextRegularNumber, number + 1);
    regular.push({ ...season, seasonNumber: number, isSpecials: false });
  }

  if (specials.length === 1) return [...regular, specials[0]];
  if (specials.length > 1) {
    const first = specials[0];
    return [
      ...regular,
      {
        ...first,
        label: 'Specials',
        title: `${baseTitle} Specials`,
        seasonNumber: 0,
        isSpecials: true,
        episodes: specials.flatMap((season) => season.episodes),
      },
    ];
  }
  return regular;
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

  if (baseAnime.mediaFormat === 'MOVIE' || isMovieFormat(baseAnime.rawFormat)) {
    const movieSeason = (baseAnime.seasons ?? []).find((season) => !isMovieFormat(season.format));
    return [{
      ...(movieSeason ?? { seasonNumber: 1, label: 'Feature Film', episodes: [] }),
      id: baseAnime.id,
      animeId: baseAnime.id,
      seasonNumber: 1,
      label: 'Feature Film',
      title: baseAnime.title,
      synopsis: baseAnime.synopsis,
      format: 'MOVIE',
    }];
  }

  const safeAioSeasons = aioSeasons.filter((season) => !isMovieFormat(season.format));
  const safeSequelChain = sequelChain.filter((entry, index) =>
    index === 0 || (!isMovieFormat(entry.rawFormat) && entry.mediaFormat !== 'MOVIE')
  );
  const cleanedBaseSeasons = (baseAnime.seasons ?? []).filter((season) => !isMovieFormat(season.format));

  const fallbackDuration = `${baseAnime.episodeDurationMinutes || 24}m`;
  const basePoster = baseAnime.anikuraPoster || baseAioMeta?.poster || baseAnime.posterUrl;
  const baseBackdrop = firstWideArtwork(
    [baseAioMeta?.background, baseAnime.anikuraBanner, baseAnime.bannerImage, baseAnime.heroUrl],
    [baseAnime.anikuraPoster, baseAioMeta?.poster, baseAnime.posterUrl]
  );
  const parentLogo = baseAioMeta?.logo || baseAnime.logoUrl || '';

  const pregroupedSequelSeasons = cleanedBaseSeasons.filter(
    (s) => Boolean((s.id || s.animeId) && (s.id || s.animeId) !== baseAnime.id)
  );

  // If fetchSequelChain found multiple sequel entries (e.g., Black Clover -> Season 2, Clannad -> After Story)
  if (safeSequelChain.length > 1) {
    const merged: SeasonData[] = safeSequelChain.map((entry, idx) => {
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
        englishTitle: entry.englishTitle,
        nativeTitle: entry.nativeTitle,
        synopsis: entryAioMeta?.description?.trim() || entry.synopsis,
        releaseYear: entry.releaseYear,
        runtimeMinutes: entry.episodeDurationMinutes,
        rating: entry.rating,
        averageScore: entry.averageScore,
        externalRatings: entry.externalRatings,
        genres: entry.genres,
        studio: entry.studio,
        writer: entry.writer,
        director: entry.director,
        trailers: entry.trailers,
        posterUrl,
        heroImageUrl,
        logoUrl,
      };
    });

    // Include any remaining AIO-only seasons (e.g. Specials or extra seasons)
    for (const aioSeason of safeAioSeasons) {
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

    return groupSpecialSeasonEntries(merged, baseAnime.title);
  }

  // Fallback before fetchSequelChain completes if Search already grouped sequels
  if (pregroupedSequelSeasons.length > 0) {
    const primarySeason =
      cleanedBaseSeasons.find((season) => season.seasonNumber === 1) ??
      cleanedBaseSeasons.find((season) => season.seasonNumber > 0);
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

    const rest = cleanedBaseSeasons.slice(1).map((s, idx) => {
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

    return groupSpecialSeasonEntries([enrichedFirst, ...rest], baseAnime.title);
  }

  // Multi-season AIO Meta under a single AniList series ID
  if (safeAioSeasons.length > 0) {
    return groupSpecialSeasonEntries(safeAioSeasons.map((season) => {
      const isSeasonOne = season.seasonNumber === 1;
      return {
        ...season,
        episodes:
          season.seasonNumber === 1 && baseAnime.anikuraEpisodes
            ? cleanedBaseSeasons.find((item) => item.seasonNumber === 1)?.episodes ?? season.episodes
            : season.episodes,
        id: season.id || baseAnime.id,
        animeId: season.animeId || baseAnime.id,
        title: season.title || (season.seasonNumber === 0
          ? `${baseAnime.title} Specials`
          : season.seasonNumber > 1 ? `${baseAnime.title} Season ${season.seasonNumber}` : baseAioMeta?.name?.trim() || baseAnime.title),
        synopsis:
          season.synopsis ||
          (isSeasonOne ? baseAioMeta?.description?.trim() || baseAnime.synopsis : undefined),
        posterUrl: season.posterUrl || (isSeasonOne ? basePoster : undefined),
        heroImageUrl: isSeasonOne
          ? (season.heroImageUrl || baseBackdrop)
          : season.heroImageUrl,
        logoUrl: season.logoUrl ?? (isSeasonOne ? parentLogo : ''),
        isSpecials: season.seasonNumber === 0 || season.isSpecials,
      };
    }), baseAnime.title);
  }

  // Default fallback to baseAnime.seasons
  if (cleanedBaseSeasons.length > 0) {
    return groupSpecialSeasonEntries(cleanedBaseSeasons.map((season, idx) => {
      const sId = season.id || season.animeId || baseAnime.id;
      return {
        ...season,
        id: sId,
        animeId: sId,
        title: season.title || (season.seasonNumber === 0
          ? `${baseAnime.title} Specials`
          : season.seasonNumber > 1 ? `${baseAnime.title} Season ${season.seasonNumber}` : baseAnime.title),
        synopsis: season.synopsis ||
          (season.seasonNumber === 1 ? baseAnime.synopsis : undefined),
        posterUrl: season.posterUrl || (season.seasonNumber === 1 ? basePoster : undefined),
        heroImageUrl: season.heroImageUrl || (season.seasonNumber === 1 ? baseBackdrop : undefined),
        logoUrl: season.logoUrl ?? (season.seasonNumber === 1 ? parentLogo : ''),
        isSpecials: season.seasonNumber === 0 || season.isSpecials,
      };
    }), baseAnime.title);
  }

  return [
    {
      id: baseAnime.id,
      seasonNumber: 1,
      label: 'Season 1',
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
  const hasOwnAnimeRecord = isBaseSeries || seasonAnime.id !== baseAnime.id;
  const seasonTitle = currentSeason?.title ||
    (hasOwnAnimeRecord ? seasonAnime.title : `${baseAnime.title} Season ${currentSeason?.seasonNumber ?? 1}`);
  const seasonDescription = currentSeason?.synopsis ||
    (hasOwnAnimeRecord ? seasonAnime.synopsis : '') ||
    (isBaseSeries ? baseAnime.synopsis : '');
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

  const resolvedTitleForFallback = seasonTitle;
  const targetLogoCandidate = targetAioMeta?.logo || currentSeason?.logoUrl ||
    (!isSpecialsSeason && allowSeasonAnimeArtwork ? seasonAnime.logoUrl : '') ||
    (isBaseSeries ? parentLogo : '');
  const hasUniqueSeasonLogo = Boolean(
    targetLogoCandidate && (!isBaseSeries ? targetLogoCandidate !== parentLogo : true)
  );
  // Prefer season-specific title art, but retain the original series logo as a
  // deliberate fallback when a season has no distinct logo of its own.
  const fallbackLogo = hasUniqueSeasonLogo ? targetLogoCandidate : parentLogo;

  const resolved = resolveDetailHeroMedia({
    aioMeta: targetAioMeta,
    backgroundFailed,
    logoFailed,
    primaryBanner,
    primaryPoster: isSpecialsSeason || !allowSeasonAnimeArtwork ? undefined : seasonAnime.anikuraPoster,
    primaryTitle: resolvedTitleForFallback,
    primaryDescription: seasonDescription,
    fallbackBackdrop,
    fallbackPoster,
    fallbackLogo,
    fallbackTitle: resolvedTitleForFallback,
    fallbackDescription: seasonDescription,
  });

  const finalLogoUrl = logoFailed
    ? ''
    : hasUniqueSeasonLogo && targetLogoCandidate !== parentLogo
      ? targetLogoCandidate
      : parentLogo;

  const usingParentLogoFallback = Boolean(
    !isBaseSeries && parentLogo && finalLogoUrl === parentLogo && !hasUniqueSeasonLogo
  );

  const heroImageUrl =
    resolved.heroImageUrl || (isBaseSeries && !backgroundFailed ? parentBackdrop : undefined);

  const posterUrl =
    currentSeason?.posterUrl || resolved.posterUrl || (isBaseSeries ? parentPoster : undefined);

  const genres =
    currentSeason?.genres?.length
      ? currentSeason.genres
      : targetAioMeta?.genres?.length
        ? targetAioMeta.genres
        : hasOwnAnimeRecord && seasonAnime.genres.length > 0
          ? seasonAnime.genres
          : isBaseSeries ? baseAnime.genres : [];

  const cast =
    hasOwnAnimeRecord && seasonAnime.cast?.length
      ? seasonAnime.cast
      : isBaseSeries ? baseAnime.cast : [];

  const trailers =
    currentSeason?.trailers?.length
      ? currentSeason.trailers
      : hasOwnAnimeRecord && seasonAnime.trailers?.length
        ? seasonAnime.trailers
        : isBaseSeries ? baseAnime.trailers : [];

  const externalLinks =
    hasOwnAnimeRecord && seasonAnime.externalLinks?.length
      ? seasonAnime.externalLinks
      : isBaseSeries ? baseAnime.externalLinks : [];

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
    subtitle: currentSeason?.nativeTitle ||
      (hasOwnAnimeRecord ? seasonAnime.nativeTitle || seasonAnime.subtitle : undefined) ||
      (isBaseSeries ? baseAnime.nativeTitle || baseAnime.subtitle : undefined),
    description: seasonDescription || resolved.description,
    posterUrl,
    heroImageUrl,
    logoUrl: finalLogoUrl,
    releaseYear: currentSeason?.releaseYear ||
      (hasOwnAnimeRecord ? seasonAnime.releaseYear : '') ||
      (isBaseSeries ? baseAnime.releaseYear : ''),
    season: hasOwnAnimeRecord ? seasonAnime.season : (isBaseSeries ? baseAnime.season : undefined),
    status: hasOwnAnimeRecord ? seasonAnime.status : (isBaseSeries ? baseAnime.status : undefined),
    totalEpisodes: currentSeason?.episodes.length
      ? currentSeason.episodes.length
      : currentSeason?.episodeCount ??
        (hasOwnAnimeRecord ? seasonAnime.totalEpisodes : isBaseSeries ? baseAnime.totalEpisodes : undefined),
    episodeDurationMinutes: currentSeason?.runtimeMinutes ||
      (hasOwnAnimeRecord ? seasonAnime.episodeDurationMinutes : 0) ||
      (isBaseSeries ? baseAnime.episodeDurationMinutes : 0) || 24,
    genres,
    studio: currentSeason?.studio ||
      (hasOwnAnimeRecord ? seasonAnime.studio : '') ||
      (isBaseSeries ? baseAnime.studio : ''),
    source: hasOwnAnimeRecord ? seasonAnime.source : (isBaseSeries ? baseAnime.source : undefined),
    rating: currentSeason?.rating ||
      (hasOwnAnimeRecord ? seasonAnime.rating : '') ||
      (isBaseSeries ? baseAnime.rating : ''),
    rawFormat: currentSeason?.format ||
      (hasOwnAnimeRecord ? seasonAnime.rawFormat : '') ||
      (isBaseSeries ? baseAnime.rawFormat : ''),
    contentAdvisories: hasOwnAnimeRecord
      ? seasonAnime.contentAdvisories
      : isBaseSeries ? baseAnime.contentAdvisories : [],
    externalLinks,
    writer: currentSeason?.writer ||
      (hasOwnAnimeRecord ? seasonAnime.writer : '') ||
      (isBaseSeries ? baseAnime.writer : ''),
    director: currentSeason?.director ||
      (hasOwnAnimeRecord ? seasonAnime.director : '') ||
      (isBaseSeries ? baseAnime.director : ''),
    averageScore: currentSeason?.averageScore ??
      (hasOwnAnimeRecord ? seasonAnime.averageScore : undefined) ??
      (isBaseSeries ? baseAnime.averageScore : undefined),
    externalRatings: currentSeason?.externalRatings ??
      (hasOwnAnimeRecord ? seasonAnime.externalRatings : undefined) ??
      (isBaseSeries ? baseAnime.externalRatings : undefined),
    cast: cast ?? [],
    trailers,
    hasAioVideos,
    usingParentLogoFallback,
  };
}
