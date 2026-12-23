import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Heart, Minus, Plus, X } from 'lucide-react';
import type { AnimeEntry } from '../types/anime';
import { useAppState } from '../context/AppStateContext';
import type { WatchStatus } from '../utils/catalog';
import {
  createCustomListObject,
  readCustomLists,
  writeCustomLists,
  type CustomLibraryList,
} from '../utils/libraryData';
import {
  loadTrackingEntryDetails,
  saveTrackingEntryDetails,
  type TrackingEntryDetails,
} from '../utils/trackingEntryStorage';
import { syncProgress, formatSyncToast } from '../services/tracking/syncOrchestrator';
import { fromLocalWatchStatus } from '../services/tracking/statusMap';

const STATUS_ROW_1: Array<{ id: WatchStatus; label: string }> = [
  { id: 'watching', label: 'Watching' },
  { id: 'completed', label: 'Completed' },
  { id: 'paused', label: 'Paused' },
];

const STATUS_ROW_2: Array<{ id: WatchStatus; label: string }> = [
  { id: 'dropped', label: 'Dropped' },
  { id: 'planToWatch', label: 'Plan to watch' },
];

export interface TrackingEntryModalProps {
  open: boolean;
  onClose: () => void;
  anime: AnimeEntry;
  displayTitle: string;
  posterUrl?: string;
  bannerUrl?: string;
  totalEpisodes?: number;
  currentSeasonNumber?: number;
}

export function TrackingEntryModal({
  open,
  onClose,
  anime,
  displayTitle,
  posterUrl,
  bannerUrl,
  totalEpisodes,
  currentSeasonNumber = 1,
}: TrackingEntryModalProps) {
  const {
    getWatchStatus,
    setWatchStatus,
    isFavorite,
    toggleFavorite,
    isAuthenticated,
    requestAuth,
    showToast,
  } = useAppState();

  const maxEpisodes =
    typeof totalEpisodes === 'number' && Number.isFinite(totalEpisodes) && totalEpisodes > 0
      ? totalEpisodes
      : 9999;

  const [initialStatus, setInitialStatus] = useState<WatchStatus | null>(null);
  const [status, setStatus] = useState<WatchStatus | null>(null);
  const [initialDetails, setInitialDetails] = useState<TrackingEntryDetails>(() =>
    loadTrackingEntryDetails(anime.id)
  );
  const [details, setDetails] = useState<TrackingEntryDetails>(() =>
    loadTrackingEntryDetails(anime.id)
  );
  const [moreOpen, setMoreOpen] = useState(false);
  const [customLists, setCustomLists] = useState<CustomLibraryList[]>([]);
  const [creatingList, setCreatingList] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [saving, setSaving] = useState(false);

  const fav = isFavorite(anime.id);

  useEffect(() => {
    if (!open) return;
    const savedStatus = getWatchStatus(anime.id) ?? null;
    const savedDetails = loadTrackingEntryDetails(anime.id);
    const lists = readCustomLists();
    const listIdsContaining = lists
      .filter((l) => l.animeIds.includes(anime.id))
      .map((l) => l.id);
    const mergedDetails: TrackingEntryDetails = {
      ...savedDetails,
      customListIds: Array.from(
        new Set([...savedDetails.customListIds, ...listIdsContaining])
      ),
    };
    setInitialStatus(savedStatus);
    setStatus(savedStatus);
    setInitialDetails(mergedDetails);
    setDetails(mergedDetails);
    setCustomLists(lists);
    setCreatingList(false);
    setNewListName('');
    setMoreOpen(false);
  }, [open, anime.id, getWatchStatus]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const isDirty = useMemo(() => {
    if (status !== initialStatus) return true;
    if (details.score !== initialDetails.score) return true;
    if (details.episodeProgress !== initialDetails.episodeProgress) return true;
    if (details.startDate !== initialDetails.startDate) return true;
    if (details.finishDate !== initialDetails.finishDate) return true;
    if (details.rewatches !== initialDetails.rewatches) return true;
    if (details.notes !== initialDetails.notes) return true;
    if (details.isPrivate !== initialDetails.isPrivate) return true;
    const a = [...details.customListIds].sort().join(',');
    const b = [...initialDetails.customListIds].sort().join(',');
    return a !== b;
  }, [status, initialStatus, details, initialDetails]);

  const handleToggleCustomList = (listId: string) => {
    setDetails((prev) => {
      const exists = prev.customListIds.includes(listId);
      return {
        ...prev,
        customListIds: exists
          ? prev.customListIds.filter((id) => id !== listId)
          : [...prev.customListIds, listId],
      };
    });
  };

  const handleCreateCustomList = () => {
    const clean = newListName.trim();
    if (!clean) return;
    const created = createCustomListObject({
      name: clean,
      animeIds: [anime.id],
    });
    const nextLists = [created, ...customLists];
    setCustomLists(nextLists);
    writeCustomLists(nextLists);
    setDetails((prev) => ({
      ...prev,
      customListIds: Array.from(new Set([...prev.customListIds, created.id])),
    }));
    setNewListName('');
    setCreatingList(false);
    showToast(`Created list "${clean}"`);
  };

  const handleSave = async () => {
    if (!isAuthenticated) {
      showToast('Sign in to save tracking progress');
      requestAuth(`/anime/${anime.id}`);
      return;
    }

    setSaving(true);
    try {
      // 1) Persist extended tracking details locally
      saveTrackingEntryDetails(anime.id, details);

      // 2) Update custom list memberships
      const latestLists = readCustomLists();
      const updatedLists = latestLists.map((list) => {
        const shouldContain = details.customListIds.includes(list.id);
        const doesContain = list.animeIds.includes(anime.id);
        if (shouldContain && !doesContain) {
          return { ...list, animeIds: [anime.id, ...list.animeIds] };
        }
        if (!shouldContain && doesContain) {
          return {
            ...list,
            animeIds: list.animeIds.filter((id) => id !== anime.id),
          };
        }
        return list;
      });
      writeCustomLists(updatedLists);

      // 3) Update canonical WatchStatus in AppState
      if (status !== initialStatus || (status && !initialStatus)) {
        setWatchStatus(anime.id, status, displayTitle);
      }

      // 4) Sync to connected external trackers (AniList / MAL / Kitsu) using existing pipeline
      if (status) {
        const trackStatus = fromLocalWatchStatus(status);
        const numericId = Number(anime.id);
        const syncRes = await syncProgress({
          anilistId:
            anime.anilistId ||
            (Number.isSafeInteger(numericId) && numericId > 0
              ? numericId
              : undefined),
          malId: anime.malId,
          kitsuId: anime.kitsuId,
          episode: details.episodeProgress,
          totalEpisodes:
            typeof totalEpisodes === 'number' && totalEpisodes > 0
              ? totalEpisodes
              : undefined,
          status: trackStatus,
          score: details.score > 0 ? details.score : undefined,
        }).catch(() => null);

        if (syncRes) {
          const msg = formatSyncToast(syncRes);
          showToast(msg || `Saved ${displayTitle}`);
        } else {
          showToast(`Saved ${displayTitle}`);
        }
      } else {
        showToast(`Saved ${displayTitle}`);
      }

      onClose();
    } finally {
      setSaving(false);
    }
  };

  const bannerSrc = bannerUrl || anime.anikuraBanner || anime.bannerImage || anime.heroUrl || posterUrl;
  const thumbSrc = posterUrl || anime.anikuraPoster || anime.posterUrl;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tracking-modal-title"
            initial={{ opacity: 0, y: 48 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 48 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-white/10 bg-[#0A0A0A] text-white shadow-2xl sm:max-w-lg sm:rounded-2xl sm:border"
          >
            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto">
              {/* Top Banner */}
              <div className="relative h-28 w-full overflow-hidden border-b border-white/10 bg-[#050505] sm:h-32">
                {bannerSrc && (
                  <img
                    src={bannerSrc}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-center opacity-75"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/40 to-black/30" />
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close list editor"
                  className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-white hover:text-black"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Overlapping Poster + Title + Favorite */}
              <div className="-mt-10 flex items-end gap-3.5 px-4 pb-4">
                <div className="relative aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#0A0A0A]">
                  {thumbSrc ? (
                    <img
                      src={thumbSrc}
                      alt={displayTitle}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[#0A0A0A] text-[10px] font-bold text-white/40">
                      NO ART
                    </div>
                  )}
                </div>

                <div className="flex min-w-0 flex-1 items-center justify-between gap-2 pb-1">
                  <div className="min-w-0">
                    <h2
                      id="tracking-modal-title"
                      className="line-clamp-2 text-lg leading-tight font-bold tracking-tight text-white"
                    >
                      {displayTitle}
                    </h2>
                    {currentSeasonNumber > 1 && (
                      <p className="mt-0.5 text-xs text-gray-400">
                        Season {currentSeasonNumber}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFavorite(anime.id, displayTitle)}
                    aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
                    aria-pressed={fav}
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${
                      fav
                        ? 'border-white bg-white text-black'
                        : 'border-white/15 bg-[#111111] text-white hover:border-white/35'
                    }`}
                  >
                    <Heart
                      className={`h-4 w-4 ${fav ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>

              <div className="space-y-4 px-4 pb-5">
                {/* Status Buttons Grid (3 + 2 crisp layout) */}
                <div>
                  <div className="grid grid-cols-3 gap-2">
                    {STATUS_ROW_1.map((item) => {
                      const active = status === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setStatus(active ? null : item.id)}
                          aria-pressed={active}
                          className={`rounded-lg border px-2 py-2.5 text-xs font-bold tracking-tight transition-colors ${
                            active
                              ? 'border-white bg-white text-black'
                              : 'border-white/12 bg-[#111111] text-white/90 hover:border-white/30'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {STATUS_ROW_2.map((item) => {
                      const active = status === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setStatus(active ? null : item.id)}
                          aria-pressed={active}
                          className={`rounded-lg border px-2 py-2.5 text-xs font-bold tracking-tight transition-colors ${
                            active
                              ? 'border-white bg-white text-black'
                              : 'border-white/12 bg-[#111111] text-white/90 hover:border-white/30'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Two Side-by-Side Steppers: Score & Episode progress */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/10 bg-[#050505] p-3">
                    <p className="mb-2 text-[11px] font-semibold text-gray-400">
                      Score
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDetails((d) => ({
                            ...d,
                            score: Math.max(0, d.score - 1),
                          }))
                        }
                        aria-label="Decrease score"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-[#111111] text-white transition-colors hover:bg-white hover:text-black"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="text-sm font-bold text-white tabular-nums">
                        {details.score} / 10
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDetails((d) => ({
                            ...d,
                            score: Math.min(10, d.score + 1),
                          }))
                        }
                        aria-label="Increase score"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-[#111111] text-white transition-colors hover:bg-white hover:text-black"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-[#050505] p-3">
                    <p className="mb-2 text-[11px] font-semibold text-gray-400">
                      Episode progress
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDetails((d) => ({
                            ...d,
                            episodeProgress: Math.max(0, d.episodeProgress - 1),
                          }))
                        }
                        aria-label="Decrease episode progress"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-[#111111] text-white transition-colors hover:bg-white hover:text-black"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="text-sm font-bold text-white tabular-nums">
                        {details.episodeProgress}
                        {typeof totalEpisodes === 'number' && totalEpisodes > 0
                          ? ` / ${totalEpisodes}`
                          : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDetails((d) => ({
                            ...d,
                            episodeProgress: Math.min(
                              maxEpisodes,
                              d.episodeProgress + 1
                            ),
                          }))
                        }
                        aria-label="Increase episode progress"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-[#111111] text-white transition-colors hover:bg-white hover:text-black"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* More details Accordion */}
                <div className="overflow-hidden rounded-xl border border-white/10 bg-[#050505]">
                  <button
                    type="button"
                    onClick={() => setMoreOpen((v) => !v)}
                    aria-expanded={moreOpen}
                    className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-white/[0.04]"
                  >
                    <span className="text-sm font-bold text-white">
                      More details
                    </span>
                    <span className="flex items-center gap-1.5 text-xs text-gray-400">
                      <span>Dates, notes, lists</span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${
                          moreOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </span>
                  </button>

                  <AnimatePresence initial={false}>
                    {moreOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden border-t border-white/10"
                      >
                        <div className="space-y-4 p-3.5">
                          {/* Start & Finish dates */}
                          <div className="grid grid-cols-2 gap-3">
                            <label className="block">
                              <span className="mb-1 block text-[11px] font-semibold text-gray-400">
                                Start date
                              </span>
                              <input
                                type="date"
                                value={details.startDate}
                                onChange={(e) =>
                                  setDetails((d) => ({
                                    ...d,
                                    startDate: e.target.value,
                                  }))
                                }
                                className="w-full rounded-lg border border-white/12 bg-[#111111] px-2.5 py-2 text-xs text-white color-scheme-dark focus:border-white/40 focus:outline-none"
                              />
                            </label>
                            <label className="block">
                              <span className="mb-1 block text-[11px] font-semibold text-gray-400">
                                Finish date
                              </span>
                              <input
                                type="date"
                                value={details.finishDate}
                                onChange={(e) =>
                                  setDetails((d) => ({
                                    ...d,
                                    finishDate: e.target.value,
                                  }))
                                }
                                className="w-full rounded-lg border border-white/12 bg-[#111111] px-2.5 py-2 text-xs text-white color-scheme-dark focus:border-white/40 focus:outline-none"
                              />
                            </label>
                          </div>

                          {/* Rewatches stepper */}
                          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0A0A0A] px-3 py-2.5">
                            <span className="text-xs font-semibold text-white">
                              Rewatches
                            </span>
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() =>
                                  setDetails((d) => ({
                                    ...d,
                                    rewatches: Math.max(0, d.rewatches - 1),
                                  }))
                                }
                                aria-label="Decrease rewatches"
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/12 bg-[#111111] text-white transition-colors hover:bg-white hover:text-black"
                              >
                                <Minus className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <span className="w-6 text-center text-sm font-bold text-white tabular-nums">
                                {details.rewatches}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setDetails((d) => ({
                                    ...d,
                                    rewatches: d.rewatches + 1,
                                  }))
                                }
                                aria-label="Increase rewatches"
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/12 bg-[#111111] text-white transition-colors hover:bg-white hover:text-black"
                              >
                                <Plus className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          {/* Notes */}
                          <label className="block">
                            <span className="mb-1 block text-[11px] font-semibold text-gray-400">
                              Notes
                            </span>
                            <textarea
                              rows={3}
                              value={details.notes}
                              onChange={(e) =>
                                setDetails((d) => ({
                                  ...d,
                                  notes: e.target.value,
                                }))
                              }
                              placeholder="Personal notes"
                              className="w-full resize-none rounded-lg border border-white/12 bg-[#111111] p-2.5 text-xs text-white placeholder-gray-500 focus:border-white/40 focus:outline-none"
                            />
                          </label>

                          {/* Custom lists */}
                          <div>
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-gray-400">
                                Custom lists
                              </span>
                              <button
                                type="button"
                                onClick={() => setCreatingList((v) => !v)}
                                className="text-xs font-semibold text-white hover:underline"
                              >
                                + New list...
                              </button>
                            </div>

                            {creatingList && (
                              <div className="mb-2 flex gap-2">
                                <input
                                  type="text"
                                  value={newListName}
                                  onChange={(e) => setNewListName(e.target.value)}
                                  placeholder="List name"
                                  className="flex-1 rounded-lg border border-white/15 bg-[#111111] px-2.5 py-1.5 text-xs text-white placeholder-gray-500 focus:border-white/40 focus:outline-none"
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleCreateCustomList();
                                    }
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={handleCreateCustomList}
                                  className="rounded-lg border border-white bg-white px-3 py-1.5 text-xs font-bold text-black"
                                >
                                  Add
                                </button>
                              </div>
                            )}

                            {customLists.length === 0 ? (
                              <p className="rounded-lg border border-white/10 bg-[#0A0A0A] px-3 py-2.5 text-xs text-gray-400">
                                No custom anime lists
                              </p>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {customLists.map((list) => {
                                  const selected = details.customListIds.includes(
                                    list.id
                                  );
                                  return (
                                    <button
                                      key={list.id}
                                      type="button"
                                      onClick={() => handleToggleCustomList(list.id)}
                                      className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                                        selected
                                          ? 'border-white bg-white text-black'
                                          : 'border-white/15 bg-[#111111] text-white/80 hover:border-white/35'
                                      }`}
                                    >
                                      {list.name}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {/* Private Toggle */}
                          <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                            <div>
                              <p className="text-xs font-bold text-white">
                                Private
                              </p>
                              <p className="text-[11px] text-gray-400">
                                Only you can see this entry
                              </p>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={details.isPrivate}
                              aria-label="Private entry"
                              onClick={() =>
                                setDetails((d) => ({
                                  ...d,
                                  isPrivate: !d.isPrivate,
                                }))
                              }
                              className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${
                                details.isPrivate
                                  ? 'border-white bg-white'
                                  : 'border-white/20 bg-[#111111]'
                              }`}
                            >
                              <span
                                className={`absolute top-0.5 h-4 w-4 rounded-full transition-all ${
                                  details.isPrivate
                                    ? 'right-0.5 bg-black'
                                    : 'left-0.5 bg-white/75'
                                }`}
                              />
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {/* Footer Save Button */}
            <div className="border-t border-white/10 bg-[#0A0A0A] p-4">
              <button
                type="button"
                disabled={saving || !isDirty}
                onClick={() => void handleSave()}
                className={`w-full rounded-lg border py-3 text-sm font-bold tracking-tight transition-colors ${
                  isDirty && !saving
                    ? 'border-white bg-white text-black hover:bg-white/90'
                    : 'cursor-not-allowed border-white/10 bg-[#111111] text-white/35'
                }`}
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
