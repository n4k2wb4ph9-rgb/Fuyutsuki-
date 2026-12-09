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
  const [provider, setProvider] = useState<StreamProviderId>(() =>
    settings.defaultAudio === 'DUB'
      ? settings.preferredServerDub
      : settings.preferredServerSub
  );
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

  const seasons = useMemo(() => {
    if (aioMeta?.videos?.length) {
      return buildSeasonsFromAioVideos(aioMeta.videos, anime.artTheme);
    }
    return anime.seasons?.length ? anime.seasons : [];
  }, [aioMeta, anime]);

  const activeSeason =
    seasons.find((s) => s.seasonNumber === seasonNum) ?? seasons[0];
  const episodes = activeSeason?.episodes ?? [];
  const activeEpisode =
    episodes.find((ep) => ep.number === episodeNum) ?? episodes[0];
  const nextEpisode = episodes.find((ep) => ep.number === episodeNum + 1);

  const watchHistoryRef = useRef(watchHistory);
  watchHistoryRef.current = watchHistory;

  const initialResumeTime = useMemo(() => {
    if (Number.isFinite(rawTimeParam) && rawTimeParam > 0) return rawTimeParam;
    return (
      getSavedResumeTime(watchHistoryRef.current, anime.id, seasonNum, episodeNum) ||
      0
    );
  }, [rawTimeParam, anime.id, seasonNum, episodeNum]);

  const handleSwitchEpisode = (num: number) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('e', String(num));
      next.delete('t');
      return next;
    });
    setEpisodesOpen(false);
  };

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 pb-24">
        <div className="flex items-center justify-between gap-3">
          <Link
            to={id ? `/anime/${id}` : '/'}
            state={{ anime }}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-sm text-white/90 hover:bg-white/10"
          >
            <ChevronLeft className="h-4 w-4" />
            <span className="line-clamp-1">Back to {anime.title}</span>
          </Link>
          <button
            type="button"
            onClick={() =>
              toggleEpisodeWatched(anime.id, seasonNum, episodeNum)
            }
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors ${
              isEpisodeWatched(anime.id, seasonNum, episodeNum)
                ? 'border-[#0A84FF]/60 bg-[#0A84FF]/20 text-[#0A84FF]'
                : 'border-white/15 bg-white/5 text-white/90 hover:bg-white/10'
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

        <div aria-label={`Video Player: ${anime.title} Episode ${episodeNum}`}>
          <AppleTVPlayer
            kitsuId={kitsuId}
            anilistId={id ?? anime.id}
            malId={anime.malId}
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
          subtitleStyle={settings.subtitles}
          volumeBoost={settings.volumeBoost}
            seekStepSeconds={settings.seekStepSeconds}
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
              if (anime?.id) {
                recordWatchHistory({
                  animeId: anime.id,
                  season: seasonNum,
                  episode: episodeNum,
                  episodeNumber: episodeNum,
                  episodeTitle: activeEpisode?.title || `Episode ${episodeNum}`,
                  currentTime: curTime,
                  duration: dur > 0 ? dur : undefined,
                  progress: progressPercent,
                  title: anime.title,
                  heroUrl: anime.heroUrl || anime.bannerImage || anime.posterUrl,
                  posterUrl: anime.posterUrl,
                });
              }
            }}
            onNotify={(message) => showToast(message)}
            variant={theaterMode ? 'fullscreen' : 'embedded'}
          />
        </div>

        <div className="space-y-2">
          <p className="text-xs uppercase tracking-wide text-white/50">
            Episode {episodeNum} · {anime.title}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {activeEpisode?.title || `Episode ${episodeNum}`}
          </h1>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <div className="inline-flex rounded-full border border-white/15 bg-white/5 p-0.5 text-sm">
              <button
                type="button"
                onClick={() => setAudioMode('SUB')}
                className={`rounded-full px-3 py-1.5 ${
                  audioMode === 'SUB' ? 'bg-white text-black' : 'text-white/80'
                }`}
              >
                Sub
              </button>
              <button
                type="button"
                onClick={() => setAudioMode('DUB')}
                className={`rounded-full px-3 py-1.5 ${
                  audioMode === 'DUB' ? 'bg-white text-black' : 'text-white/80'
                }`}
              >
                Dub
              </button>
            </div>

            <button
              type="button"
              onClick={() => setEpisodesOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-sm text-white/90"
            >
              <ListVideo className="h-4 w-4" />
              Episodes ({episodes.length})
            </button>
          </div>
        </div>

        {episodesOpen && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="grid max-h-72 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2">
              {episodes.map((ep) => (
                <button
                  key={ep.number}
                  type="button"
                  onClick={() => handleSwitchEpisode(ep.number)}
                  className={`rounded-xl px-3 py-2 text-left text-sm ${
                    ep.number === episodeNum
                      ? 'bg-white text-black'
                      : 'bg-black/30 text-white/90 hover:bg-white/10'
                  }`}
                >
                  <span className="font-medium">EP {ep.number}</span>
                  <span className="ml-2 opacity-80">{ep.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
