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
import { stripHtmlTags } from './catalog';
import { parseSeasonDescriptor } from './seasonNumber';

const OSHI_NO_KO_FINAL_SEASON_ANILIST_ID = 209827;
const OSHI_NO_KO_FINAL_SEASON_MAL_ID = 63794;

export function isUnreleasedStatus(status?: string | null): boolean {
  const normalized = (status ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  return (
    normalized === 'NOT_YET_RELEASED' ||
    normalized === 'NOT_YET_AIRED' ||
    normalized === 'COMING_SOON' ||
    normalized === 'UPCOMING'
  );
}

export function isLiveActionOrNonAnime(entry: {
  format?: string | null;
  rawFormat?: string | null;
  source?: string | null;
  title?: string | null;
}): boolean {
  const format = (entry.format ?? entry.rawFormat ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (['LIVE_ACTION', 'DRAMA', 'TV_DRAMA', 'MUSIC', 'MANGA', 'NOVEL', 'ONE_SHOT', 'LIGHT_NOVEL'].includes(format)) {
    return true;
  }
  const source = (entry.source ?? '').trim().toLowerCase();
  if (source.includes('live action') || source.includes('live-action') || source === 'drama' || source === 'tv drama') {
    return true;
  }
  const title = (entry.title ?? '').trim().toLowerCase();
  if (/\blive[\s-]?action\b/.test(title)) {
    return true;
  }
  return false;
}

function isOshiNoKoSeries(title?: string | null, anilistId?: number | null): boolean {
  if (anilistId === 150672 || anilistId === 166531 || anilistId === 182587 || anilistId === OSHI_NO_KO_FINAL_SEASON_ANILIST_ID) {
    return true;
  }
  return /\boshi\s+no\s+ko\b/i.test(title ?? '');
}

export function applyCanonicalSeasonBinding(
  season: SeasonData,
  baseAnime?: Pick<AnimeEntry, 'title' | 'anilistId' | 'malId' | 'id'>
): SeasonData {
  const isOshiFinalById =
    season.anilistId === OSHI_NO_KO_FINAL_SEASON_ANILIST_ID ||
    season.malId === OSHI_NO_KO_FINAL_SEASON_MAL_ID ||
    season.id === String(OSHI_NO_KO_FINAL_SEASON_ANILIST_ID) ||
    season.id === `mal-${OSHI_NO_KO_FINAL_SEASON_MAL_ID}` ||
    season.animeId === String(OSHI_NO_KO_FINAL_SEASON_ANILIST_ID);
  const isOshiContext =
    isOshiNoKoSeries(baseAnime?.title, baseAnime?.anilistId ?? (Number(baseAnime?.id) || undefined)) ||
    isOshiNoKoSeries(season.title, season.anilistId);
  const isOshiFinalSeason =
    isOshiFinalById ||
    (isOshiContext && (season.seasonNumber === 4 || /\bfinal\s+season\b/i.test(season.title ?? '')));

  if (isOshiFinalSeason) {
    const cleanTitle =
      season.title && !/\blive[\s-]?action\b/i.test(season.title) && season.seasonNumber !== 1
        ? season.title
        : '[Oshi no Ko] Final Season';
    return {
      ...season,
      id: String(OSHI_NO_KO_FINAL_SEASON_ANILIST_ID),
      animeId: String(OSHI_NO_KO_FINAL_SEASON_ANILIST_ID),
      anilistId: OSHI_NO_KO_FINAL_SEASON_ANILIST_ID,
      malId: OSHI_NO_KO_FINAL_SEASON_MAL_ID,
      tmdbId: undefined,
      seasonNumber: 4,
      label: season.label || 'Season 4',
      title: cleanTitle,
      status: 'NOT_YET_RELEASED',
      synopsis: season.synopsis ? stripHtmlTags(season.synopsis) : season.synopsis,
    };
  }

  const unreleased = isUnreleasedStatus(season.status);
  return {
    ...season,
    tmdbId: unreleased ? undefined : season.tmdbId,
    synopsis: season.synopsis ? stripHtmlTags(season.synopsis) : season.synopsis,
  };
}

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
      anilistId: baseAnime.anilistId || Number(baseAnime.id) || undefined,
      malId: baseAnime.malId,
      tmdbId: isUnreleasedStatus(baseAnime.status) || baseAnime.isUpcoming ? undefined : baseAnime.tmdbId,
      status: baseAnime.status,
      seasonNumber: 1,
      label: 'Feature Film',
      title: baseAnime.title,
      synopsis: stripHtmlTags(baseAnime.synopsis),
      format: 'MOVIE',
    }];
  }

  const safeAioSeasons = aioSeasons.filter(
    (season) => !isMovieFormat(season.format) && !isLiveActionOrNonAnime(season)
  );
  const safeSequelChain = sequelChain.filter((entry, index) =>
    index === 0 || (
      !isMovieFormat(entry.rawFormat) &&
      entry.mediaFormat !== 'MOVIE' &&
      !isLiveActionOrNonAnime(entry)
    )
  );
  const cleanedBaseSeasons = (baseAnime.seasons ?? []).filter(
    (season) => !isMovieFormat(season.format) && !isLiveActionOrNonAnime(season)
  );

  const fallbackDuration = `${baseAnime.episodeDurationMinutes || 24}m`;
  const basePoster = baseAnime.anikuraPoster || baseAioMeta?.poster || baseAnime.posterUrl || baseAnime.anilistPoster;
  const baseIsUnreleased = Boolean(baseAnime.isUpcoming || isUnreleasedStatus(baseAnime.status));
  const baseBackdrop = baseIsUnreleased
    ? (
        baseAnime.anikuraBanner ||
        baseAnime.bannerImage ||
        baseAnime.heroUrl ||
        baseAnime.anilistPoster ||
        baseAnime.posterUrl ||
        baseAioMeta?.background ||
        undefined
      )
    : firstWideArtwork(
        [baseAioMeta?.background, baseAnime.anikuraBanner, baseAnime.bannerImage, baseAnime.heroUrl],
        [baseAnime.anikuraPoster, baseAioMeta?.poster, baseAnime.posterUrl]
      );
  const parentLogo = baseAioMeta?.logo || baseAnime.logoUrl || '';

  const pregroupedSequelSeasons = cleanedBaseSeasons.filter(
    (s) => Boolean((s.id || s.animeId) && (s.id || s.animeId) !== baseAnime.id)
  );

  // If fetchSequelChain found multiple sequel entries (e.g., Black Clover -> Season 2, Clannad -> After Story)
  if (safeSequelChain.length > 1) {
    let nextRegularSeason = 1;
    const merged: SeasonData[] = safeSequelChain.map((entry, idx) => {
      const isPrimary = idx === 0 || entry.id === baseAnime.id;
      const preliminary = isPrimary
        ? { seasonNumber: 1, isSpecials: false, label: baseAnime.mediaFormat === 'MOVIE' ? 'Feature Film' : 'Season 1' }
        : parseSeasonDescriptor(entry.title, nextRegularSeason, entry.rawFormat);
      const isSpecials = !isPrimary && preliminary.isSpecials;
      const seasonNumber = isPrimary
        ? 1
        : isSpecials
          ? 0
          : preliminary.seasonNumber >= nextRegularSeason
            ? preliminary.seasonNumber
            : nextRegularSeason;
      if (!isSpecials) {
        nextRegularSeason = Math.max(nextRegularSeason + 1, seasonNumber + 1);
      }
      const seasonLabel = isPrimary
        ? (baseAnime.mediaFormat === 'MOVIE' ? 'Feature Film' : 'Season 1')
        : isSpecials
          ? 'Specials'
          : `Season ${seasonNumber}`;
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

      const entryUnreleased = Boolean(entry.isUpcoming || isUnreleasedStatus(entry.status));
      const entryAnikuraEpisodes = entry.anikuraEpisodes
        ? (entry.seasons ?? []).find((season) => season.seasonNumber === 1)?.episodes
        : undefined;
      let episodes = entryUnreleased
        ? []
        : entryAnikuraEpisodes ??
          (entry.seasons ?? []).find((season) => season.seasonNumber === 1)?.episodes ?? [];
      if (!entryUnreleased && isPrimary && matchingAioSeason && matchingAioSeason.episodes.length > 0) {
        episodes = entryAnikuraEpisodes?.length ? entryAnikuraEpisodes : matchingAioSeason.episodes;
      } else if (!entryUnreleased && !isPrimary && entryAioMeta && entryAioMeta.videos.length > 0) {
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
        !entryUnreleased &&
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
        entry.anilistPoster ||
        matchingAioSeason?.posterUrl ||
        (isPrimary ? basePoster : undefined);

      const posterCandidates = [entry.anikuraPoster, entryAioMeta?.poster, entry.posterUrl];

      const heroImageUrl = entryUnreleased
        ? (
            entry.anikuraBanner ||
            entry.bannerImage ||
            entry.heroUrl ||
            entry.anilistPoster ||
            entry.posterUrl ||
            (isPrimary ? baseBackdrop : undefined)
          )
        : firstWideArtwork(
            isPrimary
              ? [
                  entryAioMeta?.background,
                  entry.anikuraBanner,
                  entry.bannerImage,
                  entry.heroUrl,
                  baseAioMeta?.background,
                  baseAnime.anikuraBanner,
                  baseBackdrop,
                ]
              : [
                  entry.bannerImage,
                  entryAioMeta?.background,
                  entry.anikuraBanner,
                  entry.heroUrl,
                ],
            [...posterCandidates, matchingAioSeason?.posterUrl, baseAnime.anikuraPoster, baseAioMeta?.poster, baseAnime.posterUrl]
          ) || entry.anilistPoster || entry.posterUrl;

      const seqLogo = entryAioMeta?.logo || entry.logoUrl;
      const logoUrl = isPrimary
        ? parentLogo
        : seqLogo && seqLogo !== parentLogo
          ? seqLogo
          : '';

      const boundSeason = applyCanonicalSeasonBinding({
        id: entry.id,
        seasonNumber,
        label: seasonLabel,
        episodes,
        animeId: entry.id,
        anilistId: entry.anilistId || Number(entry.id) || undefined,
        malId: entry.malId,
        tmdbId: entryUnreleased ? undefined : entry.tmdbId,
        status: entry.status || (entryUnreleased ? 'NOT_YET_RELEASED' : undefined),
        format: entry.rawFormat,
        isSpecials,
        title: entryAioMeta?.name?.trim() || entry.title,
        englishTitle: entry.englishTitle,
        nativeTitle: entry.nativeTitle,
        synopsis: stripHtmlTags(entryAioMeta?.description?.trim() || entry.synopsis),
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
      }, baseAnime);
      return isUnreleasedStatus(boundSeason.status)
        ? { ...boundSeason, episodes: [] }
        : boundSeason;
    });

    // Include any remaining AIO-only seasons (e.g. Specials or extra seasons)
    for (const aioSeason of safeAioSeasons) {
      if (!merged.some((season) => season.seasonNumber === aioSeason.seasonNumber)) {
        const boundAio = applyCanonicalSeasonBinding({
          ...aioSeason,
          id: aioSeason.id || baseAnime.id,
          animeId: aioSeason.animeId || baseAnime.id,
          anilistId: aioSeason.anilistId || (aioSeason.seasonNumber === 1 ? baseAnime.anilistId || Number(baseAnime.id) || undefined : undefined),
          malId: aioSeason.malId || (aioSeason.seasonNumber === 1 ? baseAnime.malId : undefined),
          tmdbId: aioSeason.tmdbId ?? baseAnime.tmdbId,
          status: aioSeason.status || (aioSeason.seasonNumber === 1 ? baseAnime.status : undefined),
          title: aioSeason.title || (aioSeason.seasonNumber === 0
            ? `${baseAnime.title} Specials`
            : aioSeason.seasonNumber > 1 ? `${baseAnime.title} Season ${aioSeason.seasonNumber}` : baseAnime.title),
          synopsis: stripHtmlTags(aioSeason.synopsis),
          posterUrl: aioSeason.posterUrl || (aioSeason.seasonNumber === 1 ? basePoster : undefined),
          heroImageUrl: aioSeason.heroImageUrl || (aioSeason.seasonNumber === 1 ? baseBackdrop : undefined),
          logoUrl: aioSeason.logoUrl ?? (aioSeason.seasonNumber === 1 ? parentLogo : ''),
          isSpecials: aioSeason.seasonNumber === 0 || aioSeason.isSpecials,
        }, baseAnime);
        merged.push(
          isUnreleasedStatus(boundAio.status) ? { ...boundAio, episodes: [] } : boundAio
        );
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
    const enrichedFirst: SeasonData = applyCanonicalSeasonBinding({
      ...(primarySeason ?? { seasonNumber: 1, label: 'Season 1', episodes: [] }),
      id: baseAnime.id,
      seasonNumber: 1,
      label: primarySeason?.label || 'Season 1',
      episodes: baseAnime.anikuraEpisodes
        ? primarySeason?.episodes ?? []
        : firstAioSeason?.episodes ?? primarySeason?.episodes ?? [],
      animeId: baseAnime.id,
      anilistId: baseAnime.anilistId || Number(baseAnime.id) || undefined,
      malId: baseAnime.malId,
      tmdbId: baseIsUnreleased ? undefined : baseAnime.tmdbId,
      status: baseAnime.status || (baseIsUnreleased ? 'NOT_YET_RELEASED' : undefined),
      title: baseAioMeta?.name?.trim() || primarySeason?.title || baseAnime.title,
      synopsis: stripHtmlTags(
        baseAioMeta?.description?.trim() ||
        primarySeason?.synopsis ||
        baseAnime.synopsis
      ),
      posterUrl: basePoster || primarySeason?.posterUrl,
      heroImageUrl: baseBackdrop || primarySeason?.heroImageUrl,
      logoUrl: parentLogo || primarySeason?.logoUrl || '',
    }, baseAnime);

    const rest = cleanedBaseSeasons.slice(1).map((s, idx) => {
      const sId = s.id || s.animeId || baseAnime.id;
      const bound = applyCanonicalSeasonBinding({
        ...s,
        id: sId,
        animeId: sId,
        anilistId: s.anilistId || (Number.isInteger(Number(sId)) && Number(sId) > 0 ? Number(sId) : undefined),
        seasonNumber: s.seasonNumber || idx + 2,
        label: s.label || `Season ${idx + 2}`,
        synopsis: stripHtmlTags(s.synopsis),
        posterUrl: s.posterUrl || (s.seasonNumber === 1 ? basePoster : undefined),
        heroImageUrl: s.heroImageUrl || (s.seasonNumber === 1 ? baseBackdrop : undefined),
        logoUrl: s.logoUrl || (s.seasonNumber === 1 ? parentLogo : ''),
        isSpecials: s.seasonNumber === 0 || s.isSpecials,
      }, baseAnime);
      return isUnreleasedStatus(bound.status) ? { ...bound, episodes: [] } : bound;
    });

    return groupSpecialSeasonEntries([enrichedFirst, ...rest], baseAnime.title);
  }

  // Multi-season AIO Meta under a single AniList series ID
  if (safeAioSeasons.length > 0) {
    return groupSpecialSeasonEntries(safeAioSeasons.map((season) => {
      const isSeasonOne = season.seasonNumber === 1;
      const bound = applyCanonicalSeasonBinding({
        ...season,
        episodes:
          season.seasonNumber === 1 && baseAnime.anikuraEpisodes
            ? cleanedBaseSeasons.find((item) => item.seasonNumber === 1)?.episodes ?? season.episodes
            : season.episodes,
        id: season.id || baseAnime.id,
        animeId: season.animeId || baseAnime.id,
        anilistId: season.anilistId || (isSeasonOne ? baseAnime.anilistId || Number(baseAnime.id) || undefined : undefined),
        malId: season.malId || (isSeasonOne ? baseAnime.malId : undefined),
        tmdbId: season.tmdbId ?? (isSeasonOne && baseIsUnreleased ? undefined : baseAnime.tmdbId),
        status: season.status || (isSeasonOne ? baseAnime.status : undefined),
        title: season.title || (season.seasonNumber === 0
          ? `${baseAnime.title} Specials`
          : season.seasonNumber > 1 ? `${baseAnime.title} Season ${season.seasonNumber}` : baseAioMeta?.name?.trim() || baseAnime.title),
        synopsis: stripHtmlTags(
          season.synopsis ||
          (isSeasonOne ? baseAioMeta?.description?.trim() || baseAnime.synopsis : undefined)
        ),
        posterUrl: season.posterUrl || (isSeasonOne ? basePoster : undefined),
        heroImageUrl: isSeasonOne
          ? (season.heroImageUrl || baseBackdrop)
          : season.heroImageUrl,
        logoUrl: season.logoUrl ?? (isSeasonOne ? parentLogo : ''),
        isSpecials: season.seasonNumber === 0 || season.isSpecials,
      }, baseAnime);
      return isUnreleasedStatus(bound.status) ? { ...bound, episodes: [] } : bound;
    }), baseAnime.title);
  }

  // Default fallback to baseAnime.seasons
  if (cleanedBaseSeasons.length > 0) {
    return groupSpecialSeasonEntries(cleanedBaseSeasons.map((season) => {
      const sId = season.id || season.animeId || baseAnime.id;
      const isSeasonOne = season.seasonNumber === 1;
      const bound = applyCanonicalSeasonBinding({
        ...season,
        id: sId,
        animeId: sId,
        anilistId: season.anilistId || (isSeasonOne ? baseAnime.anilistId || Number(baseAnime.id) || undefined : undefined),
        malId: season.malId || (isSeasonOne ? baseAnime.malId : undefined),
        tmdbId: season.tmdbId ?? (isSeasonOne && baseIsUnreleased ? undefined : baseAnime.tmdbId),
        status: season.status || (isSeasonOne ? baseAnime.status : undefined),
        title: season.title || (season.seasonNumber === 0
          ? `${baseAnime.title} Specials`
          : season.seasonNumber > 1 ? `${baseAnime.title} Season ${season.seasonNumber}` : baseAnime.title),
        synopsis: stripHtmlTags(
          season.synopsis || (season.seasonNumber === 1 ? baseAnime.synopsis : undefined)
        ),
        posterUrl: season.posterUrl || (season.seasonNumber === 1 ? basePoster : undefined),
        heroImageUrl: season.heroImageUrl || (season.seasonNumber === 1 ? baseBackdrop : undefined),
        logoUrl: season.logoUrl ?? (season.seasonNumber === 1 ? parentLogo : ''),
        isSpecials: season.seasonNumber === 0 || season.isSpecials,
      }, baseAnime);
      return isUnreleasedStatus(bound.status) ? { ...bound, episodes: [] } : bound;
    }), baseAnime.title);
  }

  return [
    applyCanonicalSeasonBinding({
      id: baseAnime.id,
      seasonNumber: 1,
      label: 'Season 1',
      episodes: baseIsUnreleased
        ? []
        : [
            {
              number: 1,
              title: baseAnime.title,
              duration: fallbackDuration,
              description: stripHtmlTags(baseAnime.synopsis),
              imageUrl: baseBackdrop,
              artTheme: baseAnime.artTheme,
            },
          ],
      animeId: baseAnime.id,
      anilistId: baseAnime.anilistId || Number(baseAnime.id) || undefined,
      malId: baseAnime.malId,
      tmdbId: baseIsUnreleased ? undefined : baseAnime.tmdbId,
      status: baseAnime.status || (baseIsUnreleased ? 'NOT_YET_RELEASED' : undefined),
      title: baseAnime.title,
      synopsis: stripHtmlTags(baseAnime.synopsis),
      posterUrl: basePoster,
      heroImageUrl: baseBackdrop,
      logoUrl: parentLogo,
    }, baseAnime),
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
  const seasonDescription = stripHtmlTags(
    currentSeason?.synopsis ||
    (hasOwnAnimeRecord ? seasonAnime.synopsis : '') ||
    (isBaseSeries ? baseAnime.synopsis : '')
  );
  const seasonIsUnreleased = Boolean(
    isUnreleasedStatus(currentSeason?.status) ||
    isUnreleasedStatus(seasonAnime.status) ||
    seasonAnime.isUpcoming ||
    (isBaseSeries && (baseAnime.isUpcoming || isUnreleasedStatus(baseAnime.status)))
  );
  // A sequel or Specials entry must never inherit the parent season's imagery.
  const allowParentArtworkFallback = isBaseSeries;
  const rawTargetAioMeta = seasonIsUnreleased
    ? null
    : isBaseSeries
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

  const parentBackdrop = baseAnime.isUpcoming || isUnreleasedStatus(baseAnime.status)
    ? (baseAnime.anikuraBanner || baseAnime.bannerImage || baseAnime.heroUrl || baseAnime.anilistPoster || baseAnime.posterUrl || undefined)
    : firstWideArtwork(
        [baseAnime.anikuraBanner],
        [baseAnime.anikuraPoster, baseAioMeta?.poster, baseAnime.posterUrl]
      );
  const parentPoster =
    baseAnime.anikuraPoster || baseAioMeta?.poster || baseAnime.posterUrl || baseAnime.anilistPoster;
  const parentLogo = baseAioMeta?.logo || baseAnime.logoUrl || '';

  // TMDB/AIO Metadata background is the primary detail hero source for released seasons.
  // For unreleased seasons, prefer AniList bannerImage first, then coverImage (anilistPoster/posterUrl).
  const aioBackground = targetAioMeta?.background || (!seasonIsUnreleased && isBaseSeries ? baseAioMeta?.background : undefined);
  const primaryBanner =
    currentSeason?.heroImageUrl ||
    (!isSpecialsSeason && allowSeasonAnimeArtwork && !isBaseSeries ? seasonAnime.bannerImage : undefined) ||
    (!isSpecialsSeason && allowSeasonAnimeArtwork ? seasonAnime.anikuraBanner : undefined) ||
    (!isSpecialsSeason && allowSeasonAnimeArtwork ? seasonAnime.bannerImage : undefined) ||
    aioBackground ||
    (isBaseSeries ? baseAnime.anikuraBanner : undefined) ||
    (isBaseSeries ? baseAnime.bannerImage : undefined) ||
    (seasonIsUnreleased && !isSpecialsSeason && allowSeasonAnimeArtwork
      ? (seasonAnime.heroUrl || seasonAnime.anilistPoster || seasonAnime.posterUrl || currentSeason?.posterUrl)
      : undefined) ||
    (isBaseSeries ? parentBackdrop : undefined);
  const displayedPrimaryBackdrop = primaryBanner;
  const fallbackBackdrop = seasonIsUnreleased
    ? [
        ...(!isSpecialsSeason && allowSeasonAnimeArtwork
          ? [seasonAnime.anikuraBanner, seasonAnime.bannerImage, seasonAnime.heroUrl, seasonAnime.anilistPoster, seasonAnime.posterUrl, currentSeason?.posterUrl]
          : []),
        ...(allowParentArtworkFallback
          ? [baseAnime.anikuraBanner, baseAnime.bannerImage, parentBackdrop, baseAnime.heroUrl, baseAnime.anilistPoster, baseAnime.posterUrl]
          : []),
      ].find(
        (candidate): candidate is string =>
          typeof candidate === 'string' &&
          Boolean(candidate.trim()) &&
          (!backgroundFailed || candidate !== displayedPrimaryBackdrop)
      )
    : firstWideArtwork(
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
    (!isSpecialsSeason && allowSeasonAnimeArtwork ? seasonAnime.anilistPoster : undefined) ||
    (isBaseSeries ? parentPoster : undefined);

  const resolvedTitleForFallback = seasonTitle;
  const targetLogoCandidate = targetAioMeta?.logo || currentSeason?.logoUrl ||
    (!isSpecialsSeason && allowSeasonAnimeArtwork ? seasonAnime.logoUrl : '') ||
    (isBaseSeries ? parentLogo : '');
  const hasUniqueSeasonLogo = Boolean(
    targetLogoCandidate && (!isBaseSeries ? targetLogoCandidate !== parentLogo : true)
  );
  // Strictly scope logos to the selected season: only Season 1 uses parentLogo when present.
  // Sequels and Specials without their own distinct season logo render their text title instead.
  const fallbackLogo = isBaseSeries ? parentLogo : '';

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
    : isBaseSeries
      ? (targetLogoCandidate || parentLogo)
      : (hasUniqueSeasonLogo ? targetLogoCandidate : '');

  const usingParentLogoFallback = false;

  const heroImageUrl =
    resolved.heroImageUrl ||
    (!backgroundFailed && !isSpecialsSeason && allowSeasonAnimeArtwork
      ? seasonAnime.anilistPoster || seasonAnime.posterUrl || currentSeason?.posterUrl
      : undefined) ||
    (isBaseSeries && !backgroundFailed ? parentBackdrop : undefined);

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
    description: stripHtmlTags(seasonDescription || resolved.description),
    posterUrl,
    heroImageUrl,
    logoUrl: finalLogoUrl,
    releaseYear: currentSeason?.releaseYear ||
      (hasOwnAnimeRecord ? seasonAnime.releaseYear : '') ||
      (isBaseSeries ? baseAnime.releaseYear : ''),
    season: hasOwnAnimeRecord ? seasonAnime.season : (isBaseSeries ? baseAnime.season : undefined),
    status: currentSeason?.status || (hasOwnAnimeRecord ? seasonAnime.status : (isBaseSeries ? baseAnime.status : undefined)),
    totalEpisodes: currentSeason?.episodes.length
      ? currentSeason.episodes.length
      : currentSeason?.episodeCount ??
        (hasOwnAnimeRecord ? seasonAnime.totalEpisodes : isBaseSeries ? baseAnime.totalEpisodes : undefined),
    episodeDurationMinutes: currentSeason?.runtimeMinutes ||
      (hasOwnAnimeRecord ? seasonAnime.episodeDurationMinutes : 0) ||
      (isBaseSeries ? baseAnime.episodeDurationMinutes : 0) ||
      (seasonIsUnreleased ? 0 : 24),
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
