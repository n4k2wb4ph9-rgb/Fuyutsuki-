import type { AnimeEntry } from '../types/anime';
import type {
  ArtworkStylePreference,
  TitleLanguagePreference,
} from './settingsData';

export type AnimeTitleSource = Pick<AnimeEntry, 'title'> &
  Partial<Pick<AnimeEntry, 'id' | 'englishTitle' | 'romajiTitle' | 'nativeTitle'>>;

export type AnimeArtworkSource = Partial<
  Pick<
    AnimeEntry,
    | 'posterUrl'
    | 'anilistPoster'
    | 'bannerImage'
    | 'heroUrl'
    | 'artworkVariants'
    | 'anikuraId'
    | 'anikuraPoster'
    | 'anikuraBanner'
    | 'malId'
    | 'anilistId'
    | 'kitsuId'
    | 'tmdbId'
  >
>;

export type AnimePresentationSource = AnimeTitleSource & AnimeArtworkSource;

export type AnimeArtworkVariant = 'poster' | 'landscape' | 'hero';

function firstNonEmpty(...values: Array<string | null | undefined>): string | undefined {
  return values.find((value) => typeof value === 'string' && value.trim())?.trim();
}

/** Resolve the selected title language, falling back to the source's canonical title. */
export function getAnimeDisplayTitle(
  anime: AnimeTitleSource,
  preference: TitleLanguagePreference = 'english'
): string {
  const preferredTitle =
    preference === 'native'
      ? anime.nativeTitle
      : preference === 'romaji'
        ? anime.romajiTitle
        : anime.englishTitle;
  return firstNonEmpty(preferredTitle, anime.title) || 'Unknown Anime';
}

/**
 * Resolve style- and shape-specific art when supplied, otherwise keep the most
 * contextually relevant image selected by the caller (season, episode, trailer,
 * etc.) before falling back to the anime's standard art for the requested shape.
 */
export function getAnimeArtworkUrl(
  anime: AnimeArtworkSource | undefined,
  preference: ArtworkStylePreference,
  variant: AnimeArtworkVariant,
  fallbackUrl?: string
): string | undefined {
  const shape = variant === 'poster' ? 'poster' : 'landscape';
  const explicit = firstNonEmpty(anime?.artworkVariants?.[preference]?.[shape]);
  if (explicit) return explicit;

  const supplied = firstNonEmpty(fallbackUrl);
  if (supplied) return supplied;

  const poster = firstNonEmpty(anime?.posterUrl);
  const landscape = firstNonEmpty(anime?.bannerImage, anime?.heroUrl);
  return shape === 'poster' ? poster || landscape : landscape || poster;
}
