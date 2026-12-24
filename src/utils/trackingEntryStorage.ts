export interface TrackingEntryDetails {
  score: number; // 0..10
  episodeProgress: number; // 0..totalEpisodes
  startDate: string; // YYYY-MM-DD or ''
  finishDate: string; // YYYY-MM-DD or ''
  rewatches: number; // >= 0
  notes: string;
  customListIds: string[];
  isPrivate: boolean;
  updatedAt: number;
}

const STORAGE_PREFIX = 'fuyutsuki_tracking_entry_v1_';

export const DEFAULT_TRACKING_ENTRY_DETAILS: TrackingEntryDetails = {
  score: 0,
  episodeProgress: 0,
  startDate: '',
  finishDate: '',
  rewatches: 0,
  notes: '',
  customListIds: [],
  isPrivate: false,
  updatedAt: 0,
};

export function getTrackingEntryKey(animeId: string): string {
  return `${STORAGE_PREFIX}${animeId}`;
}

export function loadTrackingEntryDetails(animeId: string): TrackingEntryDetails {
  if (!animeId || typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_TRACKING_ENTRY_DETAILS };
  }
  try {
    const raw = window.localStorage.getItem(getTrackingEntryKey(animeId));
    if (!raw) return { ...DEFAULT_TRACKING_ENTRY_DETAILS };
    const parsed = JSON.parse(raw) as Partial<TrackingEntryDetails>;
    return {
      score:
        typeof parsed.score === 'number' && Number.isFinite(parsed.score)
          ? Math.min(10, Math.max(0, Math.round(parsed.score)))
          : 0,
      episodeProgress:
        typeof parsed.episodeProgress === 'number' &&
        Number.isFinite(parsed.episodeProgress)
          ? Math.max(0, Math.floor(parsed.episodeProgress))
          : 0,
      startDate: typeof parsed.startDate === 'string' ? parsed.startDate : '',
      finishDate: typeof parsed.finishDate === 'string' ? parsed.finishDate : '',
      rewatches:
        typeof parsed.rewatches === 'number' && Number.isFinite(parsed.rewatches)
          ? Math.max(0, Math.floor(parsed.rewatches))
          : 0,
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
      customListIds: Array.isArray(parsed.customListIds)
        ? parsed.customListIds.filter((id): id is string => typeof id === 'string')
        : [],
      isPrivate: Boolean(parsed.isPrivate),
      updatedAt:
        typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt)
          ? parsed.updatedAt
          : 0,
    };
  } catch {
    return { ...DEFAULT_TRACKING_ENTRY_DETAILS };
  }
}

export function saveTrackingEntryDetails(
  animeId: string,
  details: TrackingEntryDetails
): void {
  if (!animeId || typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      getTrackingEntryKey(animeId),
      JSON.stringify({ ...details, updatedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota errors
  }
}
