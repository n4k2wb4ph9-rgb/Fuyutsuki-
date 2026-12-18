import type { QueuedSyncItem, SyncProgressInput } from './types';

const QUEUE_KEY = 'fuyu_tracker_sync_queue_v1';
const REAUTH_KEY = 'fuyu_tracker_needs_reauth_v1';

export function readSyncQueue(): QueuedSyncItem[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as QueuedSyncItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSyncQueue(items: QueuedSyncItem[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items.slice(0, 100)));
  } catch {
    // ignore
  }
}

export function enqueueSync(input: SyncProgressInput): void {
  const items = readSyncQueue();
  const id = [
    input.anilistId || '',
    input.malId || '',
    input.kitsuId || '',
    input.episode,
  ].join(':');
  const filtered = items.filter((i) => i.id !== id);
  filtered.push({
    ...input,
    id,
    enqueuedAt: Date.now(),
    attempts: 0,
  });
  writeSyncQueue(filtered);
}

export function removeFromQueue(id: string): void {
  writeSyncQueue(readSyncQueue().filter((i) => i.id !== id));
}

export function bumpQueueAttempt(id: string): void {
  const items = readSyncQueue().map((i) =>
    i.id === id ? { ...i, attempts: i.attempts + 1 } : i
  );
  writeSyncQueue(items);
}

export type ReauthFlags = { anilist?: boolean; mal?: boolean; kitsu?: boolean };

export function readReauthFlags(): ReauthFlags {
  try {
    const raw = localStorage.getItem(REAUTH_KEY);
    return raw ? (JSON.parse(raw) as ReauthFlags) : {};
  } catch {
    return {};
  }
}

export function setReauthFlag(provider: keyof ReauthFlags, needs: boolean): void {
  try {
    const flags = readReauthFlags();
    if (needs) flags[provider] = true;
    else delete flags[provider];
    localStorage.setItem(REAUTH_KEY, JSON.stringify(flags));
  } catch {
    // ignore
  }
}
