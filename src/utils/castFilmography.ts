import type { CastMember } from '../data/mockData';

export interface ActorFilmographyItem {
  id: string;
  title: string;
  englishTitle?: string;
  romajiTitle?: string;
  nativeTitle?: string;
  subtitle: string;
  format: string;
  genres: string[];
  posterUrl?: string;
  bannerImage?: string;
  releaseYear?: string;
  averageScore?: number;
  isAdult?: boolean;
  characterName?: string;
  staffRole?: string;
}

export type FilmographyCategorySlug = 'shows' | 'kids-family' | 'movies';

export interface ActorFilmographyCategory {
  slug: FilmographyCategorySlug;
  title: string;
  items: ActorFilmographyItem[];
}

export interface StaffProfileData {
  staffId?: number;
  name: string;
  nativeName?: string;
  imageUrl?: string;
  occupations: string[];
  description?: string;
  works: ActorFilmographyItem[];
}

export function isAniListPlaceholderImage(url?: string | null): boolean {
  if (!url) return true;
  const trimmed = url.trim().toLowerCase();
  if (!trimmed) return true;
  return (
    trimmed.endsWith('/default.jpg') ||
    trimmed.endsWith('/default.png') ||
    trimmed.includes('staff/large/default') ||
    trimmed.includes('staff/medium/default')
  );
}

export function computePersonInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function buildPersonProfilePath(member: Pick<CastMember, 'staffId' | 'name'>): string {
  const encodedName = encodeURIComponent(member.name.trim());
  if (member.staffId && Number.isInteger(member.staffId) && member.staffId > 0) {
    return `/person/${member.staffId}?name=${encodedName}`;
  }
  return `/person/lookup?name=${encodedName}`;
}

export function mergeDetailCastAndCrew(
  voiceCast: CastMember[],
  crewMembers: CastMember[]
): CastMember[] {
  const result: CastMember[] = [];
  const seenKeys = new Set<string>();

  for (const person of [...voiceCast, ...crewMembers]) {
    const cleanName = person.name.trim();
    if (!cleanName) continue;
    const key = person.staffId
      ? `staff:${person.staffId}:${person.roleType ?? 'CAST'}`
      : `name:${cleanName.toLowerCase()}:${person.character.toLowerCase()}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    result.push({
      ...person,
      initials: person.initials || computePersonInitials(cleanName),
      imageUrl: isAniListPlaceholderImage(person.imageUrl)
        ? undefined
        : person.imageUrl,
    });
  }

  return result;
}

const DISQUALIFYING_MATURE_GENRES = new Set([
  'horror',
  'psychological',
  'thriller',
  'ecchi',
  'hentai',
]);

const EXPLICIT_FAMILY_GENRES = new Set(['kids', 'family', 'mahou shoujo']);

const ALL_AGES_LIGHT_GENRES = new Set([
  'slice of life',
  'comedy',
  'music',
  'sports',
]);

const DARK_TITLE_PATTERN =
  /attack on titan|shingeki no kyojin|demon slayer|kimetsu no yaiba|tokyo ghoul|chainsaw man|jujutsu kaisen|death note|berserk|evangelion|vinland saga|hell'?s paradise|parasyte|elfen lied|cyberpunk|fate\//i;

export function isKidsAndFamilyWork(item: ActorFilmographyItem): boolean {
  if (item.isAdult) return false;
  if (DARK_TITLE_PATTERN.test(item.title)) return false;

  const lowerGenres = item.genres.map((g) => g.trim().toLowerCase());
  if (lowerGenres.length === 0) return false;

  if (lowerGenres.some((g) => DISQUALIFYING_MATURE_GENRES.has(g))) {
    return false;
  }

  if (lowerGenres.some((g) => EXPLICIT_FAMILY_GENRES.has(g))) {
    return true;
  }

  // Dramatic or mystery-heavy anime (e.g. Attack on Titan, Violet Evergarden) belong in Shows/Movies,
  // not Kids & Family, unless explicitly tagged Kids/Family/Mahou Shoujo above.
  if (lowerGenres.includes('drama') || lowerGenres.includes('mystery')) {
    return false;
  }

  const hasAction = lowerGenres.includes('action');
  const hasComedy = lowerGenres.includes('comedy');

  // Action titles only qualify when explicitly paired with Comedy (e.g. Pokémon, Spy × Family).
  if (hasAction) {
    return hasComedy;
  }

  return (
    lowerGenres.some((g) => ALL_AGES_LIGHT_GENRES.has(g)) ||
    lowerGenres.includes('adventure')
  );
}

export function deriveWorkSubtitle(item: ActorFilmographyItem): string {
  const cleanGenres = item.genres
    .map((g) => g.trim())
    .filter((g) => Boolean(g));
  const preferred = cleanGenres.find(
    (g) => g.toLowerCase() !== 'anime' && g.toLowerCase() !== 'animation'
  );
  if (preferred) return preferred;
  if (cleanGenres[0]) return cleanGenres[0];
  if (item.characterName?.trim()) return item.characterName.trim();
  if (item.staffRole?.trim()) return item.staffRole.trim();
  return 'Anime';
}

export function categorizeActorFilmography(
  works: ActorFilmographyItem[]
): ActorFilmographyCategory[] {
  const deduped = new Map<string, ActorFilmographyItem>();
  for (const work of works) {
    if (!work.id || !work.title) continue;
    const existing = deduped.get(work.id);
    if (!existing) {
      deduped.set(work.id, work);
    } else if (!existing.posterUrl && work.posterUrl) {
      deduped.set(work.id, { ...existing, posterUrl: work.posterUrl });
    }
  }

  const allWorks = Array.from(deduped.values());

  const showFormats = new Set(['TV', 'TV_SHORT', 'ONA', 'OVA', 'SPECIAL']);
  const shows = allWorks.filter((w) =>
    showFormats.has((w.format || 'TV').toUpperCase())
  );
  const movies = allWorks.filter(
    (w) => (w.format || '').toUpperCase() === 'MOVIE'
  );
  const kidsFamily = allWorks.filter((w) => isKidsAndFamilyWork(w));

  const categories: ActorFilmographyCategory[] = [];
  if (shows.length > 0) {
    categories.push({
      slug: 'shows',
      title: 'Shows',
      items: shows,
    });
  }
  if (kidsFamily.length > 0) {
    categories.push({
      slug: 'kids-family',
      title: 'Kids & Family',
      items: kidsFamily,
    });
  }
  if (movies.length > 0) {
    categories.push({
      slug: 'movies',
      title: 'Movies',
      items: movies,
    });
  }

  return categories;
}

export function normalizeStaffRoleLabel(role?: string | null): string {
  const raw = (role ?? '').trim();
  if (!raw) return 'Crew';
  if (/series composition|script|screenplay/i.test(raw)) return 'Writer';
  return raw;
}
