import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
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
    settings,
    updateSubtitles,
    watchHistory,
    recordWatchHistory,
    isFavorite,
    toggleFavorite,
    isEpisodeWatched,
    toggleEpisodeWatched,
    showToast,
  } = useAppState();

  const [audioMode, setAudioMode] = useState<'SUB' | 'DUB'>(settings.defaultAudio);
  const [provider, setProvider] = useState<StreamProviderId>(() =>
    settings.defaultAudio === 'DUB'
      ? settings.preferredServerDub
      : settings.preferredServerSub
  );

  const anime = activePlayer ? getAnimeById(activePlayer.animeId) : undefined;
  const displayTitle = anime ? getAnimeDisplayTitle(anime, settings.titleLanguage) : '';
  const seasonData =
    (anime?.seasons ?? []).find((s) => s.seasonNumber === activePlayer?.season) ??
    (anime?.seasons ?? [])[0];
  const episodes = seasonData?.episodes ?? [];
  const episode =
    episodes.find((ep) => ep.number === activePlayer?.episodeNumber) ??
    episodes[0];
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

  const nextEpisode = episode
    ? episodes.find((ep) => ep.number === episode.number + 1)
    : undefined;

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
            releaseYear={anime.releaseYear}
            badges={anime.badges}
            episodeNumber={episode.number}
            episodeLabel={
              anime.mediaFormat === 'MOVIE'
                ? anime.subtitle || 'Feature Film'
                : `S${activePlayer.season} E${episode.number} · ${episode.title}`
            }
            posterUrl={playerArtwork}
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
            episodes={episodes}
            onSelectEpisode={(epNum) =>
              openPlayer(anime.id, activePlayer.season, epNum)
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
              });
            }}
            onNotify={showToast}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
