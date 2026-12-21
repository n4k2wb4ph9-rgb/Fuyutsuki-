import type {
  AnimeEntry,
  RelatedAnimePreview,
  SeasonData,
} from '../types/anime';

const SEQUEL_MEDIA_FORMATS = new Set(['TV', 'TV_SHORT', 'ONA']);

const EXPLICIT_SEQUEL_PATTERNS: RegExp[] = [
  /\bseason\s*(?:[2-9]|\d{2,})\b/i,
  /\b(?:2nd|3rd|[4-9]th|1\dth)\s+season\b/i,
  /\b(?:second|third|fourth|fifth|final)\s+season\b/i,
  /\b(?:part|cour)\s*(?:[2-9]|\d{2,})\b/i,
  /\bafter\s+story\b/i,
  /\bthe\s+final\s+chapters?\b/i,
  /\bnext\s+generations\b/i,
];

const ROMAN_SUFFIX_REGEX = /\s+(?:II|III|IV|V)$/i;

export function isSequelTitle(title: string): boolean {
  const clean = title.trim();
  if (!clean) return false;
  return EXPLICIT_SEQUEL_PATTERNS.some((pattern) => pattern.test(clean));
}

export function extractBaseSeriesTitle(title: string): string {
  let base = title.trim();
  if (!base) return '';

  // Remove common sequel suffixes & subtitles
  base = base
    .replace(/[:\-–—]\s*(?:after\s+story|final\s+season|the\s+final\s+chapters?|next\s+generations)\b.*$/i, '')
    .replace(/[:\-–—]?\s*\b(?:season\s*(?:[2-9]|\d{2,})|(?:2nd|3rd|[4-9]th|1\dth)\s+season|(?:second|third|fourth|fifth|final)\s+season)\b.*$/i, '')
    .replace(/[:\-–—]?\s*\b(?:part|cour)\s*(?:[2-9]|\d{2,})\b.*$/i, '')
    .replace(ROMAN_SUFFIX_REGEX, '')
    .replace(/[:\-–—\s]+$/, '')
    .trim()
    .toLowerCase();

  return base;
}

export function getPrequelRelation(
  item: Pick<AnimeEntry, 'relatedItems'>
): RelatedAnimePreview | undefined {
  return (item.relatedItems ?? []).find(
    (rel) =>
      rel.relationType === 'PREQUEL' &&
      (!rel.format || SEQUEL_MEDIA_FORMATS.has(rel.format.toUpperCase()))
  );
}

export function groupSequelsForSearch<T extends AnimeEntry>(items: T[]): T[] {
  if (!Array.isArray(items) || items.length === 0) return [];

  const byId = new Map<string, T>();
  for (const item of items) {
    byId.set(item.id, item);
  }

  // Map childId -> immediate parentId
  const parentOf = new Map<string, string>();

  // 1. Link via AniList PREQUEL / SEQUEL relations
  for (const item of items) {
    if (item.mediaFormat === 'MOVIE') continue;

    const prequel = getPrequelRelation(item);
    if (prequel && byId.has(prequel.id) && prequel.id !== item.id) {
      parentOf.set(item.id, prequel.id);
    }

    for (const rel of item.relatedItems ?? []) {
      const relationFormat = (rel.format || '').toUpperCase();
      const specialRelation = ['SPECIAL', 'OVA', 'OAD', 'ONA'].includes(relationFormat);
      if (
        (rel.relationType === 'SEQUEL' || specialRelation) &&
        relationFormat !== 'MOVIE' &&
        byId.has(rel.id) &&
        rel.id !== item.id
      ) {
        const child = byId.get(rel.id);
        if (child && child.mediaFormat !== 'MOVIE' && child.rawFormat?.toUpperCase() !== 'MOVIE' && !parentOf.has(rel.id)) {
          parentOf.set(rel.id, item.id);
        }
      }
    }
  }

  // 2. Fallback string-matching link when relations are absent
  const baseTitleIndex = new Map<string, T>();
  for (const item of items) {
    if (item.mediaFormat === 'MOVIE') continue;
    const normalized = item.title.trim().toLowerCase();
    if (!isSequelTitle(item.title) && !ROMAN_SUFFIX_REGEX.test(item.title)) {
      if (!baseTitleIndex.has(normalized)) {
        baseTitleIndex.set(normalized, item);
      }
    }
  }

  for (const item of items) {
    if (parentOf.has(item.id) || item.mediaFormat === 'MOVIE') continue;
    if (isSequelTitle(item.title) || ROMAN_SUFFIX_REGEX.test(item.title)) {
      const base = extractBaseSeriesTitle(item.title);
      const matchedParent = base ? baseTitleIndex.get(base) : undefined;
      if (matchedParent && matchedParent.id !== item.id) {
        parentOf.set(item.id, matchedParent.id);
      }
    }
  }

  // Resolve transitive root ancestor in `items` (e.g. S3 -> S2 -> S1)
  const resolveRootId = (id: string): string => {
    let curr = id;
    const seen = new Set<string>();
    while (parentOf.has(curr) && !seen.has(curr)) {
      seen.add(curr);
      curr = parentOf.get(curr)!;
    }
    return curr;
  };

  // Group children onto their root parent
  const groupedChildren = new Map<string, T[]>();
  const hiddenIds = new Set<string>();

  for (const item of items) {
    if (parentOf.has(item.id)) {
      const rootId = resolveRootId(item.id);
      if (rootId !== item.id && byId.has(rootId)) {
        const list = groupedChildren.get(rootId) ?? [];
        list.push(item);
        groupedChildren.set(rootId, list);
        hiddenIds.add(item.id);
        continue;
      }
    }

    // Also filter out unlinked sequels marked by relation or sequel title string
    if (item.mediaFormat !== 'MOVIE') {
      const hasPrequel = Boolean(getPrequelRelation(item));
      if (hasPrequel || isSequelTitle(item.title)) {
        hiddenIds.add(item.id);
      }
    }
  }

  const results: T[] = [];
  for (const item of items) {
    if (hiddenIds.has(item.id)) continue;

    const children = groupedChildren.get(item.id);
    if (!children || children.length === 0) {
      results.push(item);
      continue;
    }

    const sortedChildren = [...children].sort(
      (a, b) => Number(a.releaseYear || 0) - Number(b.releaseYear || 0)
    );
    const specialChildren = sortedChildren.filter((child) =>
      ['SPECIAL', 'OVA', 'OAD', 'ONA'].includes((child.rawFormat || '').toUpperCase())
    );
    const regularChildren = sortedChildren.filter((child) => !specialChildren.includes(child));

    const baseSeason1: SeasonData = (item.seasons ?? [])[0]
      ? {
          ...(item.seasons ?? [])[0],
          id: item.id,
          seasonNumber: 1,
          label: (item.seasons ?? [])[0].label || 'Season 1',
          animeId: item.id,
          title: item.title,
          synopsis: item.synopsis,
          posterUrl: item.posterUrl,
          heroImageUrl: item.bannerImage || item.heroUrl || item.posterUrl,
          logoUrl: item.logoUrl,
        }
      : {
          id: item.id,
          seasonNumber: 1,
          label: 'Season 1',
          episodes: [],
          animeId: item.id,
          title: item.title,
          synopsis: item.synopsis,
          posterUrl: item.posterUrl,
          heroImageUrl: item.bannerImage || item.heroUrl || item.posterUrl,
          logoUrl: item.logoUrl,
        };

    const childSeasons: SeasonData[] = regularChildren.map((child, idx) => ({
      id: child.id,
      seasonNumber: idx + 2,
      label: `Season ${idx + 2}`,
      episodes: (child.seasons ?? [])[0]?.episodes ?? [],
      animeId: child.id,
      anilistId: child.anilistId,
      malId: child.malId,
      tmdbId: child.tmdbId,
      format: child.rawFormat,
      title: child.title,
      englishTitle: child.englishTitle,
      nativeTitle: child.nativeTitle,
      synopsis: child.synopsis,
      releaseYear: child.releaseYear,
      runtimeMinutes: child.episodeDurationMinutes,
      rating: child.rating,
      averageScore: child.averageScore,
      externalRatings: child.externalRatings,
      genres: child.genres,
      studio: child.studio,
      writer: child.writer,
      director: child.director,
      trailers: child.trailers,
      posterUrl: child.posterUrl,
      heroImageUrl: child.bannerImage || child.heroUrl || child.posterUrl,
      logoUrl: child.logoUrl,
    }));
    if (specialChildren.length > 0) {
      const firstSpecial = specialChildren[0];
      childSeasons.push({
        id: firstSpecial.id,
        animeId: firstSpecial.id,
        anilistId: firstSpecial.anilistId,
        malId: firstSpecial.malId,
        tmdbId: firstSpecial.tmdbId,
        format: firstSpecial.rawFormat,
        seasonNumber: 0,
        label: 'Specials',
        isSpecials: true,
        title: `${item.title} Specials`,
        episodes: specialChildren.flatMap((child) => (child.seasons ?? [])[0]?.episodes ?? []),
        synopsis: firstSpecial.synopsis,
        posterUrl: firstSpecial.posterUrl,
        heroImageUrl: firstSpecial.bannerImage || firstSpecial.heroUrl,
        logoUrl: firstSpecial.logoUrl,
      });
    }

    results.push({
      ...item,
      seasons: [baseSeason1, ...childSeasons],
    });
  }

  return results;
}
