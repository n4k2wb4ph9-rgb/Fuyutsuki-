import { fetchAnimeById, fetchAnimeByMalIds } from '../api/anilist';
import { fetchUpcomingOnly } from '../api/tenrai';
import type { AnimeEntry, RelatedAnimePreview } from '../types/anime';
import { stripHtmlTags } from '../utils/catalog';
import { parseSeasonDescriptor } from '../utils/seasonNumber';
import {
  applyCanonicalSeasonBinding,
  isLiveActionOrNonAnime,
  isUnreleasedStatus,
} from '../utils/seasonMedia';

export const OSHI_NO_KO_ROOT_ANILIST_ID = 150672;
export const OSHI_NO_KO_FINAL_SEASON_ANILIST_ID = 209827;
export const OSHI_NO_KO_FINAL_SEASON_MAL_ID = 63794;

const CANONICAL_MAL_TO_ANILIST: Record<number, number> = {
  52034: 150672,
  55791: 166531,
  60058: 182587,
  63794: 209827,
};

export interface CanonicalSeasonDescriptor {
  rootAnilistId: number;
  anilistId: number;
  malId?: number;
  tmdbId?: number;
  tmdbSeasonNumber?: number;
  seasonNumber: number;
  label: string;
  isSpecials: boolean;
  format?: string;
  status?: string;
  isUnreleased: boolean;
  title: string;
  englishTitle?: string;
  romajiTitle?: string;
  nativeTitle?: string;
  coverImage?: string;
  bannerImage?: string;
  relations?: RelatedAnimePreview[];
}

export interface CanonicalFranchiseResolution {
  rootId: string;
  rootAnilistId: number;
  targetAnilistId?: number;
  targetSeasonNumber: number;
  rootAnime: AnimeEntry;
  chain: AnimeEntry[];
  seasons: CanonicalSeasonDescriptor[];
  targetSeason?: CanonicalSeasonDescriptor;
  shouldRedirectToRoot: boolean;
}

export interface ResolveCanonicalSeasonParams {
  id?: string;
  anilistId?: number;
  malId?: number;
  rootAnilistId?: number;
  seasonNumber?: number;
  baseAnime?: AnimeEntry;
  signal?: AbortSignal;
  enrichUnreleasedWithTenrai?: boolean;
}

const franchiseChainCache = new Map<number, AnimeEntry[]>();

export function clearCanonicalSeasonCache(): void {
  franchiseChainCache.clear();
}

function isMovieFormat(format?: string | null): boolean {
  return (format ?? '').trim().toUpperCase() === 'MOVIE';
}

function isSpecialFormat(format?: string | null): boolean {
  return ['SPECIAL', 'OVA', 'OAD', 'ONA'].includes((format ?? '').trim().toUpperCase());
}

function isRegularSeriesFormat(format?: string | null): boolean {
  const normalized = (format ?? '').trim().toUpperCase();
  return !normalized || normalized === 'TV' || normalized === 'TV_SHORT';
}

export function sanitizeCanonicalAnimeEntry(entry: AnimeEntry): AnimeEntry {
  const isOshiFinal =
    entry.anilistId === OSHI_NO_KO_FINAL_SEASON_ANILIST_ID ||
    entry.malId === OSHI_NO_KO_FINAL_SEASON_MAL_ID ||
    entry.id === String(OSHI_NO_KO_FINAL_SEASON_ANILIST_ID) ||
    entry.id === `mal-${OSHI_NO_KO_FINAL_SEASON_MAL_ID}`;
  const unreleased = isOshiFinal || Boolean(entry.isUpcoming || isUnreleasedStatus(entry.status));

  if (isOshiFinal) {
    const safeTitle =
      entry.title && !/\blive[\s-]?action\b/i.test(entry.title)
        ? entry.title
        : '[Oshi no Ko] Final Season';
    return {
      ...entry,
      id: String(OSHI_NO_KO_FINAL_SEASON_ANILIST_ID),
      anilistId: OSHI_NO_KO_FINAL_SEASON_ANILIST_ID,
      malId: OSHI_NO_KO_FINAL_SEASON_MAL_ID,
      tmdbId: undefined,
      title: safeTitle,
      status: 'NOT_YET_RELEASED',
      isUpcoming: true,
      synopsis: stripHtmlTags(entry.synopsis),
      posterUrl: entry.anilistPoster || entry.posterUrl,
      heroUrl: entry.bannerImage || entry.heroUrl || entry.anilistPoster || entry.posterUrl,
    };
  }

  return {
    ...entry,
    tmdbId: unreleased ? undefined : entry.tmdbId,
    isUpcoming: unreleased || undefined,
    synopsis: stripHtmlTags(entry.synopsis),
  };
}

function pickMainlinePrequelRelation(entry: AnimeEntry): RelatedAnimePreview | undefined {
  const prequels = (entry.relatedItems ?? []).filter((rel) => {
    if (rel.relationType !== 'PREQUEL') return false;
    if (isMovieFormat(rel.format)) return false;
    if (!isRegularSeriesFormat(rel.format)) return false;
    if (isLiveActionOrNonAnime({ format: rel.format, title: rel.title })) return false;
    return true;
  });
  return prequels[0];
}

function buildFallbackEntryFromRelation(
  relation: RelatedAnimePreview,
  fallbackFrom: AnimeEntry
): AnimeEntry {
  const id = Number(relation.anilistId ?? relation.id);
  const cleanTitle = relation.title || `Anime #${id}`;
  return sanitizeCanonicalAnimeEntry({
    ...fallbackFrom,
    id: String(id),
    anilistId: id,
    malId: relation.malId,
    tmdbId: undefined,
    kitsuId: undefined,
    anikuraId: undefined,
    title: cleanTitle,
    englishTitle: relation.englishTitle,
    romajiTitle: relation.romajiTitle,
    nativeTitle: relation.nativeTitle,
    posterUrl: relation.posterUrl ?? '',
    anilistPoster: relation.posterUrl ?? undefined,
    anikuraPoster: undefined,
    anikuraBanner: undefined,
    artworkVariants: undefined,
    bannerImage: relation.bannerImage ?? undefined,
    heroUrl: relation.bannerImage || relation.posterUrl || undefined,
    logoUrl: undefined,
    mediaFormat: isMovieFormat(relation.format) ? 'MOVIE' : 'TV',
    rawFormat: relation.format ?? fallbackFrom.rawFormat,
    releaseYear: relation.releaseYear ?? '',
    totalEpisodes: relation.totalEpisodes,
    synopsis: '',
    status: undefined,
    isUpcoming: undefined,
    upcoming: undefined,
    seasons: [],
    relatedItems: [],
  });
}

/**
 * Pure deterministic franchise builder given a starting entry and all fetched AniList records.
 */
export function buildCanonicalFranchiseFromEntries(params: {
  targetEntry: AnimeEntry;
  allEntriesById: ReadonlyMap<number, AnimeEntry>;
  requestedSeasonNumber?: number;
}): CanonicalFranchiseResolution {
  const cleanTarget = sanitizeCanonicalAnimeEntry(params.targetEntry);
  const targetAnilistId = cleanTarget.anilistId || (Number(cleanTarget.id) || 0);

  if (
    cleanTarget.mediaFormat === 'MOVIE' ||
    isMovieFormat(cleanTarget.rawFormat) ||
    isLiveActionOrNonAnime(cleanTarget)
  ) {
    const unreleased = Boolean(cleanTarget.isUpcoming || isUnreleasedStatus(cleanTarget.status));
    const singleSeason: CanonicalSeasonDescriptor = {
      rootAnilistId: targetAnilistId,
      anilistId: targetAnilistId,
      malId: cleanTarget.malId,
      tmdbId: unreleased ? undefined : cleanTarget.tmdbId,
      tmdbSeasonNumber: undefined,
      seasonNumber: 1,
      label: 'Feature Film',
      isSpecials: false,
      format: cleanTarget.rawFormat || 'MOVIE',
      status: cleanTarget.status,
      isUnreleased: unreleased,
      title: cleanTarget.title,
      englishTitle: cleanTarget.englishTitle,
      romajiTitle: cleanTarget.romajiTitle,
      nativeTitle: cleanTarget.nativeTitle,
      coverImage: cleanTarget.anilistPoster || cleanTarget.posterUrl,
      bannerImage: cleanTarget.bannerImage,
      relations: cleanTarget.relatedItems,
    };
    return {
      rootId: cleanTarget.id,
      rootAnilistId: targetAnilistId,
      targetAnilistId: targetAnilistId || undefined,
      targetSeasonNumber: 1,
      rootAnime: cleanTarget,
      chain: [cleanTarget],
      seasons: [singleSeason],
      targetSeason: singleSeason,
      shouldRedirectToRoot: false,
    };
  }

  // 1. Walk backward along PREQUEL edges to locate canonical root entry
  let rootAnime = cleanTarget;
  const visitedBackward = new Set<number>();
  if (targetAnilistId > 0) visitedBackward.add(targetAnilistId);

  const canRedirectBackward =
    !isMovieFormat(cleanTarget.rawFormat) &&
    (isRegularSeriesFormat(cleanTarget.rawFormat) ||
      targetAnilistId === OSHI_NO_KO_FINAL_SEASON_ANILIST_ID ||
      cleanTarget.malId === OSHI_NO_KO_FINAL_SEASON_MAL_ID);

  if (canRedirectBackward) {
    for (let step = 0; step < 10; step += 1) {
      const prequel = pickMainlinePrequelRelation(rootAnime);
      if (!prequel) break;
      const preqId = Number(prequel.anilistId ?? prequel.id);
      if (!Number.isInteger(preqId) || preqId <= 0 || visitedBackward.has(preqId)) break;
      visitedBackward.add(preqId);
      const found = params.allEntriesById.get(preqId);
      if (!found || isMovieFormat(found.rawFormat) || isLiveActionOrNonAnime(found)) break;
      rootAnime = sanitizeCanonicalAnimeEntry(found);
    }
  }

  const rootAnilistId = rootAnime.anilistId || Number(rootAnime.id) || targetAnilistId;

  // 2. Walk forward from rootAnime along SEQUEL (and attached specials) edges
  const chain: AnimeEntry[] = [rootAnime];
  const visitedForward = new Set<string>([rootAnime.id]);
  const queue: Array<{ anime: AnimeEntry; depth: number }> = [{ anime: rootAnime, depth: 0 }];

  while (queue.length > 0) {
    const { anime: current, depth } = queue.shift()!;
    if (depth >= 12) continue;

    const childRelations = (current.relatedItems ?? [])
      .filter((rel) => {
        const format = (rel.format || '').trim().toUpperCase();
        if (format === 'MOVIE') return false;
        if (isLiveActionOrNonAnime({ format: rel.format, title: rel.title })) return false;
        if (visitedForward.has(rel.id)) return false;
        const descriptor = parseSeasonDescriptor(rel.title, depth + 2, format);
        const isSpecialEntry = descriptor.isSpecials || isSpecialFormat(format);
        return rel.relationType === 'SEQUEL' || (depth === 0 && isSpecialEntry);
      })
      .sort((a, b) => {
        const aDesc = parseSeasonDescriptor(a.title, depth + 2, a.format);
        const bDesc = parseSeasonDescriptor(b.title, depth + 2, b.format);
        const aOrder = aDesc.isSpecials ? Number.MAX_SAFE_INTEGER : aDesc.seasonNumber;
        const bOrder = bDesc.isSpecials ? Number.MAX_SAFE_INTEGER : bDesc.seasonNumber;
        return aOrder - bOrder;
      });

    for (const rel of childRelations) {
      if (visitedForward.has(rel.id)) continue;
      visitedForward.add(rel.id);
      const idNum = Number(rel.anilistId ?? rel.id);
      const lookedUp = Number.isInteger(idNum) && idNum > 0
        ? params.allEntriesById.get(idNum)
        : undefined;
      const resolvedEntry = sanitizeCanonicalAnimeEntry(
        lookedUp ?? buildFallbackEntryFromRelation(rel, current)
      );
      if (isMovieFormat(resolvedEntry.rawFormat) || isLiveActionOrNonAnime(resolvedEntry)) continue;
      chain.push(resolvedEntry);
      queue.push({ anime: resolvedEntry, depth: depth + 1 });
    }
  }

  // Ensure targetEntry itself is included if it somehow didn't get visited forward (edge symmetry fallback)
  if (!chain.some((entry) => entry.id === cleanTarget.id || (targetAnilistId > 0 && entry.anilistId === targetAnilistId))) {
    chain.push(cleanTarget);
  }

  // 3. Assign deterministic canonical season numbers (keeping Specials = 0 isolated from regular numbering)
  let nextRegularSeasonNumber = 1;
  const descriptors: CanonicalSeasonDescriptor[] = chain.map((entry, idx) => {
    const isPrimary = idx === 0;
    const rawFormat = entry.rawFormat || (entry.mediaFormat === 'MOVIE' ? 'MOVIE' : 'TV');
    const preliminary = isPrimary
      ? { seasonNumber: 1, isSpecials: false, label: 'Season 1' }
      : parseSeasonDescriptor(entry.title, nextRegularSeasonNumber, rawFormat);

    const isSpecials = !isPrimary && preliminary.isSpecials;
    const assignedSeasonNumber = isPrimary
      ? 1
      : isSpecials
        ? 0
        : preliminary.seasonNumber >= nextRegularSeasonNumber
          ? preliminary.seasonNumber
          : nextRegularSeasonNumber;

    if (!isSpecials) {
      nextRegularSeasonNumber = Math.max(nextRegularSeasonNumber + 1, assignedSeasonNumber + 1);
    }

    const bound = applyCanonicalSeasonBinding(
      {
        id: entry.id,
        animeId: entry.id,
        anilistId: entry.anilistId || Number(entry.id) || undefined,
        malId: entry.malId,
        tmdbId: isUnreleasedStatus(entry.status) || entry.isUpcoming ? undefined : entry.tmdbId,
        seasonNumber: assignedSeasonNumber,
        label: isSpecials ? 'Specials' : preliminary.label,
        isSpecials,
        format: rawFormat,
        status: entry.status,
        title: entry.title,
        englishTitle: entry.englishTitle,
        nativeTitle: entry.nativeTitle,
        synopsis: stripHtmlTags(entry.synopsis),
        episodes: [],
      },
      rootAnime
    );

    const unreleased = Boolean(entry.isUpcoming || isUnreleasedStatus(bound.status || entry.status));
    return {
      rootAnilistId,
      anilistId: bound.anilistId || entry.anilistId || Number(entry.id) || 0,
      malId: bound.malId ?? entry.malId,
      tmdbId: unreleased ? undefined : bound.tmdbId ?? rootAnime.tmdbId,
      tmdbSeasonNumber: unreleased ? undefined : bound.seasonNumber,
      seasonNumber: bound.seasonNumber,
      label: bound.label,
      isSpecials: Boolean(bound.isSpecials),
      format: bound.format || rawFormat,
      status: bound.status || entry.status,
      isUnreleased: unreleased,
      title: bound.title || entry.title,
      englishTitle: entry.englishTitle,
      romajiTitle: entry.romajiTitle,
      nativeTitle: entry.nativeTitle,
      coverImage: entry.anilistPoster || entry.posterUrl,
      bannerImage: entry.bannerImage,
      relations: entry.relatedItems,
    };
  });

  const normalizedChain = chain.map((entry, idx) => {
    const desc = descriptors[idx];
    if (!desc) return entry;
    return {
      ...entry,
      id: String(desc.anilistId || entry.id),
      anilistId: desc.anilistId || entry.anilistId,
      malId: desc.malId ?? entry.malId,
      tmdbId: desc.isUnreleased ? undefined : entry.tmdbId,
      status: desc.status || entry.status,
      isUpcoming: desc.isUnreleased || undefined,
      isSpecials: desc.isSpecials,
      synopsis: stripHtmlTags(entry.synopsis),
    };
  });

  const targetDescriptor =
    descriptors.find(
      (d) =>
        (targetAnilistId > 0 && d.anilistId === targetAnilistId) ||
        (cleanTarget.malId && d.malId === cleanTarget.malId)
    ) ??
    (typeof params.requestedSeasonNumber === 'number'
      ? descriptors.find((d) => d.seasonNumber === params.requestedSeasonNumber)
      : undefined) ??
    descriptors[0];

  const targetSeasonNumber = targetDescriptor?.seasonNumber ?? 1;
  const shouldRedirectToRoot =
    rootAnilistId > 0 &&
    targetAnilistId > 0 &&
    rootAnilistId !== targetAnilistId;

  return {
    rootId: String(rootAnilistId || rootAnime.id),
    rootAnilistId,
    targetAnilistId: targetDescriptor?.anilistId || targetAnilistId || undefined,
    targetSeasonNumber,
    rootAnime: normalizedChain[0] ?? rootAnime,
    chain: normalizedChain,
    seasons: descriptors,
    targetSeason: targetDescriptor,
    shouldRedirectToRoot,
  };
}

function mergeCallerEntryMetadata(
  canonical: AnimeEntry,
  caller?: AnimeEntry | null
): AnimeEntry {
  if (!caller) return canonical;
  const matches =
    caller.id === canonical.id ||
    (caller.anilistId && caller.anilistId === canonical.anilistId) ||
    (caller.malId && canonical.malId && caller.malId === canonical.malId);
  if (!matches) return canonical;

  const isUnreleased = Boolean(canonical.isUpcoming || isUnreleasedStatus(canonical.status) || caller.isUpcoming || isUnreleasedStatus(caller.status));
  const cleanSynopsis = stripHtmlTags(caller.synopsis) || canonical.synopsis;
  const canonicalTitleLooksGood =
    canonical.title &&
    !/^MAL #\d+$/i.test(canonical.title) &&
    !/^Anime #\d+$/i.test(canonical.title);

  return sanitizeCanonicalAnimeEntry({
    ...canonical,
    title: canonicalTitleLooksGood ? canonical.title : (caller.title || canonical.title),
    malId: canonical.malId || caller.malId,
    tmdbId: isUnreleased ? undefined : canonical.tmdbId || caller.tmdbId,
    kitsuId: canonical.kitsuId || caller.kitsuId,
    anikuraId: canonical.anikuraId || caller.anikuraId,
    anikuraPoster: caller.anikuraPoster || canonical.anikuraPoster,
    anikuraBanner: caller.anikuraBanner || canonical.anikuraBanner,
    posterUrl: caller.anikuraPoster || canonical.posterUrl || caller.posterUrl,
    anilistPoster: canonical.anilistPoster || caller.anilistPoster,
    bannerImage: caller.anikuraBanner || canonical.bannerImage || caller.bannerImage,
    heroUrl: caller.anikuraBanner || canonical.bannerImage || canonical.heroUrl || caller.heroUrl,
    upcoming: caller.upcoming || canonical.upcoming,
    synopsis:
      canonical.synopsis && canonical.synopsis !== canonical.title
        ? canonical.synopsis
        : cleanSynopsis,
  });
}

async function resolveStartingAnilistId(
  params: ResolveCanonicalSeasonParams
): Promise<number | undefined> {
  if (params.anilistId && Number.isInteger(params.anilistId) && params.anilistId > 0) {
    return params.anilistId;
  }
  const numericId = Number(params.id);
  if (Number.isInteger(numericId) && numericId > 0) {
    return numericId;
  }
  if (params.baseAnime?.anilistId && params.baseAnime.anilistId > 0) {
    return params.baseAnime.anilistId;
  }

  const parsedMalId =
    params.malId ||
    params.baseAnime?.malId ||
    (params.id?.startsWith('mal-') ? Number(params.id.slice(4)) : Number.NaN);

  if (Number.isInteger(parsedMalId) && parsedMalId > 0) {
    if (CANONICAL_MAL_TO_ANILIST[parsedMalId]) {
      return CANONICAL_MAL_TO_ANILIST[parsedMalId];
    }
    try {
      const matched = await fetchAnimeByMalIds([parsedMalId], params.signal);
      if (matched[0]?.anilistId) {
        return matched[0].anilistId;
      }
    } catch {
      // Allow fallback handling when AniList MAL cross-reference fails
    }
  }

  return undefined;
}

/**
 * Unified canonical season & franchise resolver used by DetailPage and card entry points.
 * Walks PREQUEL edges back to the canonical root show and builds the ordered season chain.
 * Strictly obeys the Tenrai rule: only queries Tenrai for NOT_YET_RELEASED / "Not yet aired".
 */
export async function resolveCanonicalSeason(
  params: ResolveCanonicalSeasonParams
): Promise<CanonicalFranchiseResolution | null> {
  const signal = params.signal;
  const startId = await resolveStartingAnilistId(params);
  if (signal?.aborted) return null;

  if (!startId) {
    const rawMalId =
      params.malId ||
      params.baseAnime?.malId ||
      (params.id?.startsWith('mal-') ? Number(params.id.slice(4)) : Number.NaN);
    const baseEntry = params.baseAnime;
    const seemsUnreleased = Boolean(
      baseEntry?.isUpcoming ||
      isUnreleasedStatus(baseEntry?.status) ||
      (Number.isInteger(rawMalId) && rawMalId > 0 && params.id?.startsWith('mal-'))
    );
    if (Number.isInteger(rawMalId) && rawMalId > 0 && seemsUnreleased) {
      const tenraiEntry = await fetchUpcomingOnly({
        malId: rawMalId,
        status: baseEntry?.status || (baseEntry?.isUpcoming ? 'Not yet aired' : undefined),
        signal,
        existing: baseEntry,
      });
      const resolvedEntry = sanitizeCanonicalAnimeEntry(tenraiEntry || baseEntry || {
        id: params.id || `mal-${rawMalId}`,
        malId: rawMalId,
        title: `MAL #${rawMalId}`,
        genre: 'Anime',
        genres: ['Anime'],
        categoryLabel: 'TV Show',
        releaseYear: '',
        episodeDurationMinutes: 0,
        rating: 'Unknown',
        studio: 'Unknown',
        regionOfOrigin: 'Japan',
        badges: ['Coming soon'],
        synopsis: '',
        mediaFormat: 'TV',
        status: 'NOT_YET_RELEASED',
        isUpcoming: true,
        seasons: [],
        relatedIds: [],
        cast: [],
        artTheme: { from: '#050A1F', via: '#0E1F47', to: '#000000', accent: '#0A84FF', motif: 'portal' },
      });
      return buildCanonicalFranchiseFromEntries({
        targetEntry: resolvedEntry,
        allEntriesById: new Map(),
        requestedSeasonNumber: params.seasonNumber,
      });
    }
    return null;
  }

  const allEntriesById = new Map<number, AnimeEntry>();
  const ensureFetched = async (id: number): Promise<AnimeEntry | null> => {
    if (allEntriesById.has(id)) return allEntriesById.get(id)!;
    try {
      const fetched = await fetchAnimeById(id, signal);
      const merged = sanitizeCanonicalAnimeEntry(mergeCallerEntryMetadata(fetched, params.baseAnime));
      allEntriesById.set(id, merged);
      return merged;
    } catch {
      return null;
    }
  };

  let targetEntry: AnimeEntry | null = null;
  if (
    params.baseAnime &&
    (params.baseAnime.anilistId === startId || Number(params.baseAnime.id) === startId) &&
    (params.baseAnime.relatedItems?.length ?? 0) > 0
  ) {
    targetEntry = sanitizeCanonicalAnimeEntry(params.baseAnime);
    allEntriesById.set(startId, targetEntry);
  } else {
    targetEntry = await ensureFetched(startId);
  }

  if (!targetEntry) return null;

  // Check cached chain for either startId or rootId after discovering prequels
  const visitedBack = new Set<number>([startId]);
  let cursor: AnimeEntry = targetEntry;
  if (!isMovieFormat(targetEntry.rawFormat) && !isLiveActionOrNonAnime(targetEntry)) {
    for (let hop = 0; hop < 10; hop += 1) {
      if (signal?.aborted) break;
      const prequel = pickMainlinePrequelRelation(cursor);
      if (!prequel) break;
      const preqId = Number(prequel.anilistId ?? prequel.id);
      if (!Number.isInteger(preqId) || preqId <= 0 || visitedBack.has(preqId)) break;
      visitedBack.add(preqId);
      const fetchedPreq = await ensureFetched(preqId);
      if (!fetchedPreq || isMovieFormat(fetchedPreq.rawFormat) || isLiveActionOrNonAnime(fetchedPreq)) break;
      cursor = fetchedPreq;
    }
  }

  const rootId = cursor.anilistId || Number(cursor.id) || startId;
  const cachedChain = franchiseChainCache.get(rootId);
  if (cachedChain && cachedChain.length > 0) {
    for (const cachedNode of cachedChain) {
      const nid = cachedNode.anilistId || Number(cachedNode.id);
      if (Number.isInteger(nid) && nid > 0 && !allEntriesById.has(nid)) {
        allEntriesById.set(nid, sanitizeCanonicalAnimeEntry(mergeCallerEntryMetadata(cachedNode, params.baseAnime)));
      }
    }
  } else {
    // Walk forward from cursor along SEQUEL (and depth-0 specials) edges
    const visitedForward = new Set<number>([rootId]);
    const queue: Array<{ entry: AnimeEntry; depth: number }> = [{ entry: cursor, depth: 0 }];
    while (queue.length > 0) {
      if (signal?.aborted) break;
      const { entry, depth } = queue.shift()!;
      if (depth >= 12) continue;

      const rels = (entry.relatedItems ?? []).filter((rel) => {
        const format = (rel.format || '').trim().toUpperCase();
        if (format === 'MOVIE') return false;
        if (isLiveActionOrNonAnime({ format: rel.format, title: rel.title })) return false;
        const descriptor = parseSeasonDescriptor(rel.title, depth + 2, format);
        const isSpecialEntry = descriptor.isSpecials || isSpecialFormat(format);
        return rel.relationType === 'SEQUEL' || (depth === 0 && isSpecialEntry);
      });

      for (const rel of rels) {
        const nextId = Number(rel.anilistId ?? rel.id);
        if (!Number.isInteger(nextId) || nextId <= 0 || visitedForward.has(nextId)) continue;
        visitedForward.add(nextId);
        const nextEntry = await ensureFetched(nextId);
        if (nextEntry && !isMovieFormat(nextEntry.rawFormat) && !isLiveActionOrNonAnime(nextEntry)) {
          queue.push({ entry: nextEntry, depth: depth + 1 });
        }
      }
    }
  }

  let resolution = buildCanonicalFranchiseFromEntries({
    targetEntry,
    allEntriesById,
    requestedSeasonNumber: params.seasonNumber,
  });

  // Strictly Tenrai-guard unreleased target enrichment when requested
  if (
    params.enrichUnreleasedWithTenrai &&
    resolution.targetSeason?.isUnreleased &&
    (resolution.targetSeason.malId || resolution.targetSeason.anilistId)
  ) {
    const targetChainEntry =
      resolution.chain.find((e) => e.anilistId === resolution.targetSeason?.anilistId) ??
      resolution.rootAnime;
    const needsSynopsisOrUpcoming =
      !targetChainEntry.upcoming ||
      !targetChainEntry.synopsis ||
      targetChainEntry.synopsis === targetChainEntry.title;
    if (needsSynopsisOrUpcoming) {
      const tenraiData = await fetchUpcomingOnly({
        malId: resolution.targetSeason.malId,
        anilistId: resolution.targetSeason.anilistId,
        status: resolution.targetSeason.status,
        signal,
        existing: targetChainEntry,
      });
      if (tenraiData && !signal?.aborted) {
        const enrichedEntry = mergeCallerEntryMetadata(targetChainEntry, {
          ...tenraiData,
          id: targetChainEntry.id,
          anilistId: targetChainEntry.anilistId,
          malId: targetChainEntry.malId ?? tenraiData.malId,
        });
        if (targetChainEntry.anilistId) {
          allEntriesById.set(targetChainEntry.anilistId, enrichedEntry);
        }
        resolution = buildCanonicalFranchiseFromEntries({
          targetEntry:
            enrichedEntry.id === targetEntry.id ? enrichedEntry : targetEntry,
          allEntriesById,
          requestedSeasonNumber: params.seasonNumber,
        });
      }
    }
  }

  if (!signal?.aborted && resolution.rootAnilistId > 0 && resolution.chain.length > 0) {
    franchiseChainCache.set(resolution.rootAnilistId, resolution.chain);
  }

  return resolution;
}
