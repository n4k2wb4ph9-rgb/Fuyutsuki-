import { DEFAULT_TRACKER_SYNC_PREFS, type TrackerSyncPrefs } from './types';

const PREFS_KEY = 'fuyu_tracker_sync_prefs_v1';

export function readTrackerSyncPrefs(): TrackerSyncPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_TRACKER_SYNC_PREFS };
    const parsed = JSON.parse(raw) as Partial<TrackerSyncPrefs>;
    return {
      anilist: parsed.anilist !== false,
      mal: parsed.mal !== false,
      kitsu: parsed.kitsu !== false,
    };
  } catch {
    return { ...DEFAULT_TRACKER_SYNC_PREFS };
  }
}

export function writeTrackerSyncPrefs(prefs: TrackerSyncPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}
