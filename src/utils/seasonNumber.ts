export interface SeasonDescriptor {
  seasonNumber: number;
  isSpecials: boolean;
  label: string;
}

/** Parse common AniList sequel titles into a stable app/TMDB season index. */
export function parseSeasonDescriptor(
  title: string | undefined,
  fallbackSeasonNumber = 1,
  format?: string
): SeasonDescriptor {
  const clean = (title ?? '').trim();
  const normalizedFormat = (format ?? '').trim().toUpperCase();
  const specialPattern = /\b(specials?|ova|oad|ona|extra episodes?)\b/i;
  const isSpecials = specialPattern.test(clean) || ['SPECIAL', 'OVA', 'OAD'].includes(normalizedFormat);
  if (isSpecials) return { seasonNumber: 0, isSpecials: true, label: 'Specials' };

  const patterns = [
    /\bseason\s*(\d+)\b/i,
    /\b(\d+)(?:st|nd|rd|th)\s+season\b/i,
    /\bseason\s+(one|two|three|four|five|six|seven|eight|nine|ten)\b/i,
  ];
  const words: Record<string, number> = {
    one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  };
  for (const pattern of patterns) {
    const match = pattern.exec(clean);
    if (!match) continue;
    const parsed = Number(match[1]) || words[match[1].toLowerCase()];
    if (Number.isInteger(parsed) && parsed > 0) {
      return { seasonNumber: parsed, isSpecials: false, label: `Season ${parsed}` };
    }
  }

  // Leave named/Final Season sequels to relation-order fallback in the caller.
  const fallback = Number.isInteger(fallbackSeasonNumber) && fallbackSeasonNumber > 0
    ? fallbackSeasonNumber
    : 1;
  return { seasonNumber: fallback, isSpecials: false, label: `Season ${fallback}` };
}

/** Choose Season 1 by default even when Specials sorts before it in a catalog. */
export function getDefaultSeasonNumber(seasons: readonly { seasonNumber: number }[]): number {
  return seasons.find((season) => season.seasonNumber === 1)?.seasonNumber ??
    seasons.find((season) => season.seasonNumber > 0)?.seasonNumber ??
    1;
}
