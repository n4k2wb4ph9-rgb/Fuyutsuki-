import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { fetchAnimeById } from '../api/anilist';
import { useAppState } from '../context/AppStateContext';
import { getSavedResumeTime } from '../utils/catalog';
import {
  getAnimeArtworkUrl,
  getAnimeDisplayTitle,
} from '../utils/animePresentation';
import {
  AppleTVPlayer,
  STREAM_PROVIDER_OPTIONS,
  type StreamProviderId,
} from './AppleTVPlayer';

export function LiquidGlassVideoPlayer() {
  const navigate = useNavigate();
  const {
    activePlayer,
    closePlayer,
    openPlayer,
    getAnimeById,
    registerEntries,
    catalogMap,
    settings,
    updateSettings,
    updateSubtitles,
    watchHistory,
    recordWatchHistory,
    isFavorite,
    toggleFavorite,
    isEpisodeWatched,
    toggleEpisodeWatched,
    showToast,
    recordCompletionIfFinal,
  } = useAppState();

  const [audioMode, setAudioMode] = useState<'SUB' | 'DUB'>(settings.defaultAudio);
  const [provider, setProvider] = useState<StreamProviderId>(() =>
    settings.defaultAudio === 'DUB'
      ? settings.preferredServerDub
      : settings.preferredServerSub
  );

  useEffect(() => {
    setAudioMode(settings.defaultAudio);
  }, [settings.defaultAudio]);

  useEffect(() => {
    const nextProvider =
      settings.defaultAudio === 'DUB'
        ? settings.preferredServerDub
        : settings.preferredServerSub;
    setProvider(nextProvider);
  }, [settings.defaultAudio, settings.preferredServerDub, settings.preferredServerSub]);

  // Ensure activePlayer always hydrates metadata if triggered before catalog loaded it
  useEffect(() => {
    if (!activePlayer?.animeId) return;
    if (catalogMap[activePlayer.animeId]) return;
    const numericId = Number(activePlayer.animeId);
    if (!Number.isInteger(numericId) || numericId <= 0) return;

    const controller = new AbortController();
    fetchAnimeById(numericId, controller.signal)
      .then((entry) => {
        if (!controller.signal.aborted && entry) {
          registerEntries([entry]);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [activePlayer?.animeId, catalogMap, registerEntries]);

  const anime = activePlayer ? getAnimeById(activePlayer.animeId) : undefined;
  const displayTitle = anime ? getAnimeDisplayTitle(anime, settings.titleLanguage) : '';
  const seasonData =
    (anime?.seasons ?? []).find((s) => s.seasonNumber === activePlayer?.season) ??
    (anime?.seasons ?? [])[0];
  const rawEpisodes = seasonData?.episodes ?? [];
  const episodes = useMemo(() => {
    if (settings.showFillerEpisodes) return rawEpisodes;
    return rawEpisodes.filter((ep) => {
      const flagged = (ep as unknown as { isFiller?: boolean; filler?: boolean });
      if (flagged.isFiller || flagged.filler) return false;
      return !/\(filler\)|\[filler\]/i.test(ep.title || '');
    });
  }, [rawEpisodes, settings.showFillerEpisodes]);
  const episode = useMemo(() => {
    if (!activePlayer || !anime) return undefined;
    const matched =
      episodes.find((ep) => ep.number === activePlayer.episodeNumber) ??
      rawEpisodes.find((ep) => ep.number === activePlayer.episodeNumber) ??
      episodes[0] ??
      rawEpisodes[0];
    if (matched) return matched;
    return {
      number: activePlayer.episodeNumber,
      title:
        anime.mediaFormat === 'MOVIE'
          ? anime.subtitle || 'Feature Film'
          : `Episode ${activePlayer.episodeNumber}`,
      duration: `${anime.episodeDurationMinutes ?? 24}m`,
      description: anime.synopsis || '',
      artTheme: anime.artTheme,
    };
  }, [activePlayer, anime, episodes, rawEpisodes]);
  const playerArtwork = anime
    ? getAnimeArtworkUrl(
        anime,
        settings.artworkStyle,
        'hero',
        episode?.imageUrl || anime.heroUrl || anime.posterUrl
      )
    : undefined;

  const watchHistoryRef = useRef(watchHistory);
  watchHistoryRef.current = watchHistory;

  const initialResumeTime = useMemo(() => {
    if (!activePlayer || !anime) return 0;
    if (
      typeof activePlayer.resumeSeconds === 'number' &&
      activePlayer.resumeSeconds >= 1
    ) {
      return activePlayer.resumeSeconds;
    }
    return getSavedResumeTime(
      watchHistoryRef.current,
      anime.id,
      activePlayer.season,
      activePlayer.episodeNumber
    );
  }, [activePlayer, anime]);

  const isMovie = anime?.mediaFormat === 'MOVIE';
  const totalEps =
    seasonData?.episodeCount ??
    (seasonData?.episodes.length ? seasonData.episodes.length : undefined) ??
    anime?.totalEpisodes;
  const nextEpisode = useMemo(() => {
    if (!episode || isMovie) return undefined;
    return episodes.find((ep) => ep.number > episode.number);
  }, [episodes, episode, isMovie]);

  return (
    <AnimatePresence>
      {activePlayer && anime && episode && (
        <motion.div
          key={`${activePlayer.animeId}-${activePlayer.season}-${activePlayer.episodeNumber}`}
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          role="dialog"
          aria-modal="true"
          aria-label={`Now playing ${displayTitle} ${episode.title}`}
          className="fixed inset-0 z-[100] h-[100dvh] w-full bg-black text-white select-none"
        >
          <AppleTVPlayer
            variant="fullscreen"
            anilistId={anime.id}
            malId={anime.malId}
            kitsuId={anime.kitsuId}
            title={displayTitle}
            logoUrl={seasonData?.logoUrl || anime.logoUrl}
            releaseYear={anime.releaseYear}
            badges={anime.badges}
            seasonNumber={activePlayer.season}
            episodeNumber={episode.number}
            episodeTitle={episode.title}
            episodeDescription={episode.description}
            episodeLabel={
              anime.mediaFormat === 'MOVIE'
                ? anime.subtitle || 'Feature Film'
                : `S${activePlayer.season} E${episode.number} · ${episode.title}`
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
              nextEpisode
                ? () => openPlayer(anime.id, activePlayer.season, nextEpisode.number)
                : undefined
            }
            onBack={closePlayer}
            backLabel="Back"
            isFavorite={isFavorite(anime.id)}
            onToggleFavorite={() => toggleFavorite(anime.id, displayTitle)}
            isWatched={isEpisodeWatched(anime.id, activePlayer.season, episode.number)}
            onToggleWatched={() =>
              toggleEpisodeWatched(anime.id, activePlayer.season, episode.number)
            }
            seasons={anime.seasons ?? []}
            episodes={episodes}
            onSelectEpisode={(epNum) =>
              openPlayer(anime.id, activePlayer.season, epNum)
            }
            onSelectSeasonEpisode={(nextSeason, nextEp) =>
              openPlayer(anime.id, nextSeason, nextEp)
            }
            onOpenAnimeDetails={() => {
              closePlayer();
              navigate(`/anime/${anime.id}`, { state: { anime } });
            }}
            initialTime={initialResumeTime}
            onTimeProgress={(progressPercent, curTime, dur) => {
              recordWatchHistory({
                animeId: anime.id,
                season: activePlayer.season,
                episode: episode.number,
                episodeNumber: episode.number,
                episodeTitle: episode.title,
                currentTime: curTime,
                duration: dur > 0 ? dur : undefined,
                progress: progressPercent,
                title: anime.title,
                heroUrl: anime.heroUrl || anime.bannerImage || anime.posterUrl,
                posterUrl: anime.posterUrl,
                logoUrl: seasonData?.logoUrl || anime.logoUrl,
                isMovie,
                totalEpisodes: totalEps,
              });
              recordCompletionIfFinal({
                animeId: anime.id,
                totalEpisodes: totalEps,
                animeStatus: anime.status,
                isMovie,
                currentEpisode: episode.number,
                currentTime: curTime,
                duration: dur,
                ended: progressPercent >= 100,
              });
            }}
            onNotify={showToast}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
