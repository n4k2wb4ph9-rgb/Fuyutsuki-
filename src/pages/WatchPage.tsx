import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { CheckCircle2, ChevronLeft, ListVideo } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { fetchAnimeById } from '../api/anilist';
import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';
import type { AnimeEntry } from '../data/mockData';
import { buildSeasonsFromAioVideos } from '../utils/aioMetaMapper';
import { getSavedResumeTime } from '../utils/catalog';
import {
  AppleTVPlayer,
  STREAM_PROVIDER_OPTIONS,
  type StreamProviderId,
} from '../components/AppleTVPlayer';

export function WatchPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const {
    getAnimeById,
    registerEntries,
    settings,
    watchHistory,
    recordWatchHistory,
    isEpisodeWatched,
    toggleEpisodeWatched,
    showToast,
  } = useAppState();

  const seasonNum = Math.max(1, Number(searchParams.get('s') || '1') || 1);
  const episodeNum = Math.max(1, Number(searchParams.get('e') || '1') || 1);
  const rawTimeParam = Number(searchParams.get('t') || '0');
  const rawKitsuParam = Number(searchParams.get('kitsuId') || '0');
  const kitsuId =
    Number.isInteger(rawKitsuParam) && rawKitsuParam > 0
      ? rawKitsuParam
      : undefined;

  const routeAnime = (location.state as { anime?: AnimeEntry } | null)?.anime;
  const fallbackAnime = routeAnime ?? getAnimeById(id);
  const [anime, setAnime] = useState<AnimeEntry>(fallbackAnime);
  const [aioMeta, setAioMeta] = useState<AioMetaData | null>(null);

  const [audioMode, setAudioMode] = useState<'SUB' | 'DUB'>(settings.defaultAudio);
  const [provider, setProvider] = useState<StreamProviderId>('auto');
  const [theaterMode, setTheaterMode] = useState(false);
  const [episodesOpen, setEpisodesOpen] = useState(false);

  useEffect(() => {
    const base = routeAnime ?? getAnimeById(id);
    setAnime(base);
    setAioMeta(null);
    if (!id) return;

    const controller = new AbortController();
    let mounted = true;

    fetchAioMeta(id, {
      kitsuId,
      title: base.title,
      type: base.mediaFormat === 'MOVIE' ? 'movie' : 'series',
      signal: controller.signal,
    })
      .then((meta) => {
        if (mounted && meta) {
          setAioMeta(meta);
        }
      })
      .catch(() => {
        // Keep AniList / local fallback
      });

    const numericId = Number(id);
    if (Number.isInteger(numericId) && numericId > 0) {
      fetchAnimeById(numericId, controller.signal)
        .then((detailed) => {
          if (!mounted) return;
          setAnime(detailed);
          registerEntries([detailed]);
        })
        .catch(() => {
          // Keep base entry
        });
    }

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [id, kitsuId, routeAnime, getAnimeById, registerEntries]);

  const aioSeasons = useMemo(() => {
    if (!aioMeta || aioMeta.videos.length === 0) return [];
    return buildSeasonsFromAioVideos(
      aioMeta.videos,
      anime.artTheme,
      `${anime.episodeDurationMinutes || 24}m`,
      aioMeta.background || aioMeta.poster || anime.heroUrl || anime.posterUrl
    );
  }, [aioMeta, anime]);

  const activeSeasons = aioSeasons.length > 0 ? aioSeasons : anime.seasons;
  const seasonData =
    activeSeasons.find((s) => s.seasonNumber === seasonNum) ?? activeSeasons[0];
  const episodes = useMemo(() => {
    const raw = seasonData?.episodes ?? [];
    if (aioSeasons.length > 0 || anime.mediaFormat === 'MOVIE' || raw.length >= 12) {
      return raw;
    }
    return Array.from({ length: 12 }, (_, idx) => {
      if (raw[idx]) return raw[idx];
      return {
        number: idx + 1,
        title: `Episode ${idx + 1}`,
        duration: `${anime.episodeDurationMinutes || 24}m`,
        description: anime.synopsis,
        imageUrl: anime.heroUrl || anime.posterUrl,
        artTheme: anime.artTheme,
      };
    });
  }, [aioSeasons.length, seasonData, anime]);

  const activeEpisode =
    episodes.find((ep) => ep.number === episodeNum) ?? episodes[0];
  const nextEpisode = episodes.find((ep) => ep.number === episodeNum + 1);

  const watchHistoryRef = useRef(watchHistory);
  watchHistoryRef.current = watchHistory;

  const initialResumeTime = useMemo(() => {
    if (Number.isFinite(rawTimeParam) && rawTimeParam >= 1) {
      return rawTimeParam;
    }
    return anime?.id
      ? getSavedResumeTime(watchHistoryRef.current, anime.id, seasonNum, episodeNum)
      : 0;
  }, [anime?.id, seasonNum, episodeNum, rawTimeParam]);

  const handleSwitchEpisode = (epNumber: number) => {
    const nextParams: Record<string, string> = {
      s: String(seasonNum),
      e: String(epNumber),
    };
    if (kitsuId) nextParams.kitsuId = String(kitsuId);
    setSearchParams(nextParams);
    setEpisodesOpen(false);
  };

  return (
    <div className="min-h-screen pb-16 text-left">
      <div
        className={`mx-auto px-4 pt-4 sm:px-8 sm:pt-5 ${
          theaterMode ? 'max-w-full' : 'max-w-6xl'
        }`}
      >
        {/* Top Back Navigation */}
        <div
          className={`mb-3 flex min-h-[44px] items-center justify-between ${
            theaterMode ? 'pl-14' : 'pl-14 min-[1320px]:pl-0'
          }`}
        >
          <button
            type="button"
            onClick={() => navigate(`/anime/${anime.id}`, { state: { anime } })}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Back to {anime.title}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              toggleEpisodeWatched(anime.id, seasonNum, episodeNum)
            }
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
              isEpisodeWatched(anime.id, seasonNum, episodeNum)
                ? 'border-[#0A84FF]/60 bg-[#0A84FF]/20 text-[#0A84FF]'
                : 'border-white/10 bg-white/5 text-gray-300 hover:text-white'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              {isEpisodeWatched(anime.id, seasonNum, episodeNum)
                ? 'Watched'
                : 'Mark Watched'}
            </span>
          </button>
        </div>

        {/* Apple TV Stremio HLS/MP4 Video Player */}
        <div aria-label={`Video Player: ${anime.title} Episode ${episodeNum}`}>
          <AppleTVPlayer
            kitsuId={kitsuId}
            anilistId={id ?? anime.id}
            title={anime.title}
            episodeNumber={episodeNum}
            episodeLabel={`S${seasonNum} E${episodeNum} · ${activeEpisode?.title || `Episode ${episodeNum}`}`}
            posterUrl={activeEpisode?.imageUrl || anime.heroUrl || anime.posterUrl}
            audioMode={audioMode}
            onAudioModeChange={(mode) => {
              setAudioMode(mode);
              showToast(`Audio switched to ${mode}`);
            }}
            provider={provider}
            onProviderChange={(srv) => {
              setProvider(srv);
              const label =
                STREAM_PROVIDER_OPTIONS.find((o) => o.id === srv)?.label ?? srv;
              showToast(`Switched stream source to ${label}`);
            }}
            autoSkipIntro={settings.autoSkipIntro}
            autoplayNext={settings.autoplayNext}
            subtitlesEnabled={settings.subtitlesEnabled}
            nextEpisodeLabel={
              nextEpisode ? `Next: EP ${nextEpisode.number}` : undefined
            }
            onNextEpisode={
              nextEpisode
                ? () => handleSwitchEpisode(nextEpisode.number)
                : undefined
            }
            theaterMode={theaterMode}
            onToggleTheater={() => setTheaterMode((t) => !t)}
            initialTime={initialResumeTime}
            onTimeProgress={(progressPercent, curTime, dur) => {
              if (anime?.id && activeEpisode) {
                recordWatchHistory({
                  animeId: anime.id,
                  season: seasonNum,
                  episode: episodeNum,
                  episodeNumber: episodeNum,
                  episodeTitle: activeEpisode.title,
                  currentTime: curTime,
                  duration: dur > 0 ? dur : undefined,
                  progress: progressPercent,
                  title: anime.title,
                  heroUrl: anime.heroUrl || anime.bannerImage || anime.posterUrl,
                  posterUrl: anime.posterUrl,
                });
              }
            }}
            onNotify={showToast}
          />
        </div>

        {/* Below Video: Episode Title + Sub/Dub + Provider Selector + Episode List */}
        <div className="mt-5 flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
              Episode {episodeNum} ·{' '}
              <Link
                to={`/anime/${anime.id}`}
                state={{ anime }}
                className="text-white hover:underline"
              >
                {anime.title}
              </Link>
            </p>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-white sm:text-2xl">
              {activeEpisode?.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Sub / Dub Switcher */}
            <div className="inline-flex rounded-xl border border-white/10 bg-white/5 p-0.5">
              {(['SUB', 'DUB'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setAudioMode(mode);
                    showToast(`Audio switched to ${mode}`);
                  }}
                  className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    audioMode === mode
                      ? 'bg-white text-black'
                      : 'text-gray-300 hover:text-white'
                  }`}
                >
                  {mode === 'SUB' ? 'Sub' : 'Dub'}
                </button>
              ))}
            </div>

            {/* Provider Switcher */}
            <select
              aria-label="Stream server"
              value={provider}
              onChange={(e) => {
                const next = e.target.value as StreamProviderId;
                setProvider(next);
                const label =
                  STREAM_PROVIDER_OPTIONS.find((o) => o.id === next)?.label ?? next;
                showToast(`Switched stream source to ${label}`);
              }}
              className="h-10 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-semibold text-white focus:border-[#0A84FF] focus:outline-none"
            >
              {STREAM_PROVIDER_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-zinc-900 text-white">
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setEpisodesOpen((o) => !o)}
              aria-expanded={episodesOpen}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              <ListVideo className="h-4 w-4 text-[#0A84FF]" />
              <span>Episodes ({episodes.length})</span>
            </button>
          </div>
        </div>

        {/* Quick Episode Switcher Grid */}
        {episodesOpen && (
          <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-4 md:grid-cols-6">
            {episodes.map((ep) => (
              <button
                key={ep.number}
                type="button"
                onClick={() => handleSwitchEpisode(ep.number)}
                className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                  ep.number === episodeNum
                    ? 'border-[#0A84FF] bg-[#0A84FF]/20 font-bold text-white'
                    : 'border-white/10 bg-white/5 text-gray-300 hover:bg-white/10'
                }`}
              >
                <span className="block text-[10px] text-gray-400">
                  EP {ep.number}
                </span>
                <span className="block truncate text-white">{ep.title}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
