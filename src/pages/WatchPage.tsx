import { useEffect, useMemo, useRef, useState } from 'react';
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';
import { fetchAnimeById } from '../api/anilist';
import { fetchAioMeta, type AioMetaData } from '../api/aioMeta';
import { resolveAnikuraIds } from '../services/anikuraCatalog';
import type { AnimeEntry } from '../types/anime';
import { buildSeasonsFromAioVideos } from '../utils/aioMetaMapper';
import { getSavedResumeTime } from '../utils/catalog';
import {
  getAnimeArtworkUrl,
  getAnimeDisplayTitle,
} from '../utils/animePresentation';
import { useTrackerSync } from '../hooks/useTrackerSync';
import { TrackerSyncStatus } from '../components/TrackerSyncStatus';
import { toLocalWatchStatus } from '../services/tracking';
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
    updateSettings,
    updateSubtitles,
    watchHistory,
    recordWatchHistory,
    isEpisodeWatched,
    toggleEpisodeWatched,
    isFavorite,
    toggleFavorite,
    showToast,
    getWatchStatus,
    setWatchStatus,
    recordCompletionIfFinal,
  } = useAppState();

  const rawSeasonNumber = searchParams.get('s');
  const parsedSeasonNumber = rawSeasonNumber === null ? Number.NaN : Number(rawSeasonNumber);
  const seasonNum = Number.isInteger(parsedSeasonNumber) && parsedSeasonNumber >= 0
    ? parsedSeasonNumber
    : 1;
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
          const merged = {
            ...detailed,
            kitsuId: kitsuId ?? base.kitsuId ?? detailed.kitsuId,
          };
          setAnime(merged);
          registerEntries([merged]);
          if (!merged.kitsuId) {
            void resolveAnikuraIds(
              { anilistId: numericId, malId: merged.malId, title: merged.title },
              controller.signal
            )
              .then((resolved) => {
                if (!mounted || !resolved.kitsuId) return;
                setAnime((prev) => ({
                  ...prev,
                  kitsuId: resolved.kitsuId,
                  malId: prev.malId ?? resolved.malId,
                }));
              })
              .catch(() => {});
          }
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
    seasons.find((s) => s.seasonNumber === seasonNum) ??
    seasons.find((s) => s.seasonNumber === 1) ??
    seasons.find((s) => s.seasonNumber > 0);
  const rawEpisodes = activeSeason?.episodes ?? [];
  const isMovie = anime.mediaFormat === 'MOVIE';
  const episodes = useMemo(() => {
    if (isMovie || settings.showFillerEpisodes) return rawEpisodes;
    return rawEpisodes.filter((ep) => {
      const flagged = ep as unknown as { isFiller?: boolean; filler?: boolean };
      if (flagged.isFiller || flagged.filler) return false;
      return !/\(filler\)|\[filler\]/i.test(ep.title || '');
    });
  }, [rawEpisodes, settings.showFillerEpisodes, isMovie]);
  const activeEpisode =
    episodes.find((ep) => ep.number === episodeNum) ??
    rawEpisodes.find((ep) => ep.number === episodeNum) ??
    episodes[0] ??
    rawEpisodes[0];
  const nextEpisode = isMovie
    ? undefined
    : episodes.find((ep) => ep.number > episodeNum);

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
  };


  const totalEps = anime.totalEpisodes ||
    activeSeason?.episodes.length ||
    anime.seasons?.find((season) => season.seasonNumber === 1)?.episodes.length;
  const localStatus = getWatchStatus(anime.id);
  const {
    syncState,
    onPlaybackProgress,
    onMarkWatched,
    onStartPlayback,
  } = useTrackerSync({
    anilistId: id ?? anime.anilistId ?? anime.id,
    malId: anime.malId,
    kitsuId: kitsuId ?? anime.kitsuId,
    totalEpisodes: totalEps,
    previousLocalStatus: localStatus,
    showToast,
    enableQueueFlush: true,
  });

  useEffect(() => {
    onStartPlayback(episodeNum);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anime.id, episodeNum]);

  const displayTitle = getAnimeDisplayTitle(anime, settings.titleLanguage);
  const playerArtwork = getAnimeArtworkUrl(
    anime,
    settings.artworkStyle,
    'hero',
    activeEpisode?.imageUrl || anime.heroUrl || anime.posterUrl
  );

  return (
    <>
    <AppleTVPlayer
      variant="fullscreen"
      kitsuId={kitsuId ?? anime.kitsuId}
      anilistId={id ?? anime.id}
      malId={anime.malId}
      title={displayTitle}
      logoUrl={activeSeason?.logoUrl || anime.logoUrl}
      releaseYear={anime.releaseYear}
      badges={anime.badges}
      seasonNumber={seasonNum}
      episodeNumber={episodeNum}
      episodeTitle={activeEpisode?.title}
      episodeDescription={activeEpisode?.description}
      episodeLabel={
        anime.mediaFormat === 'MOVIE'
          ? anime.subtitle || 'Feature Film'
          : `S${seasonNum} E${episodeNum} · ${activeEpisode?.title || `Episode ${episodeNum}`}`
      }
      posterUrl={playerArtwork}
      contentAdvisories={anime.contentAdvisories}
      isMovie={isMovie}
      ageRating={anime.rating}
      playbackSpeed={settings.playbackSpeed ?? 1}
      onPlaybackSpeedChange={(speed) => updateSettings({ playbackSpeed: speed })}
      getEpisodeProgress={(sNum, eNum) => {
        const match = watchHistory.find(
          (item) =>
            item.animeId === anime.id &&
            item.season === sNum &&
            (item.episodeNumber ?? item.episode) === eNum
        );
        return match?.progress ?? 0;
      }}
      isEpisodeWatched={(sNum, eNum) => isEpisodeWatched(anime.id, sNum, eNum)}
      nextEpisodeInfo={
        nextEpisode
          ? {
              episodeNumber: nextEpisode.number,
              title: nextEpisode.title || `Episode ${nextEpisode.number}`,
              imageUrl: nextEpisode.imageUrl,
            }
          : undefined
      }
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
      subtitleAppearance={settings.subtitles.playerAppearance}
      onSubtitleAppearanceChange={(nextAppearance) =>
        updateSubtitles({ playerAppearance: nextAppearance })
      }
      videoTuning={settings.videoTuning}
      onVideoTuningChange={(nextTuning) =>
        updateSettings({ videoTuning: nextTuning })
      }
      volumeBoost={settings.volumeBoost}
      seekStepSeconds={settings.seekStepSeconds || 10}
      nextEpisodeLabel={
        nextEpisode ? `Next: EP ${nextEpisode.number}` : undefined
      }
      onNextEpisode={
        nextEpisode ? () => handleSwitchEpisode(nextEpisode.number) : undefined
      }
      onBack={() => navigate(id ? `/anime/${id}` : '/', { state: { anime } })}
      backLabel={`Back`}
      isFavorite={isFavorite(anime.id)}
      onToggleFavorite={() => toggleFavorite(anime.id, displayTitle)}
      isWatched={isEpisodeWatched(anime.id, seasonNum, episodeNum)}
      onToggleWatched={() => {
        toggleEpisodeWatched(anime.id, seasonNum, episodeNum);
        void onMarkWatched(episodeNum).then((result) => {
          if (result?.status) {
            setWatchStatus(anime.id, toLocalWatchStatus(result.status), displayTitle);
          }
        });
      }}
      seasons={seasons}
      episodes={episodes}
      onSelectEpisode={handleSwitchEpisode}
      onSelectSeasonEpisode={(nextSeason, nextEp) => {
        setSearchParams((prev) => {
          const next = new URLSearchParams(prev);
          next.set('s', String(nextSeason));
          next.set('e', String(nextEp));
          next.delete('t');
          return next;
        });
      }}
      onOpenAnimeDetails={() =>
        navigate(id ? `/anime/${id}` : '/', { state: { anime } })
      }
      initialTime={initialResumeTime}
      onTimeProgress={(progressPercent, curTime, dur) => {
        onPlaybackProgress(progressPercent, episodeNum);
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
            logoUrl: activeSeason?.logoUrl || anime.logoUrl,
            isMovie,
            totalEpisodes: totalEps,
          });
          recordCompletionIfFinal({
            animeId: anime.id,
            totalEpisodes: totalEps,
            animeStatus: anime.status,
            isMovie,
            currentEpisode: episodeNum,
            currentTime: curTime,
            duration: dur,
            ended: progressPercent >= 100,
          });
        }
      }}
      onNotify={(message) => showToast(message)}
    />
    <div className="pointer-events-none fixed bottom-20 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-black/55 px-3 py-1.5 backdrop-blur-md">
      <TrackerSyncStatus
        anilist={syncState.anilist}
        mal={syncState.mal}
        kitsu={syncState.kitsu}
      />
    </div>
    </>
  );
}
