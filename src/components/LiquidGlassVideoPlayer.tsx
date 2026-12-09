import { useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppState } from '../context/AppStateContext';
import { getSavedResumeTime } from '../utils/catalog';
import {
  AppleTVPlayer,
  STREAM_PROVIDER_OPTIONS,
  type StreamProviderId,
} from './AppleTVPlayer';

export function LiquidGlassVideoPlayer() {
  const {
    activePlayer,
    closePlayer,
    openPlayer,
    getAnimeById,
    settings,
    watchHistory,
    recordWatchHistory,
    showToast,
  } = useAppState();

  const [audioMode, setAudioMode] = useState<'SUB' | 'DUB'>(settings.defaultAudio);
  const [provider, setProvider] = useState<StreamProviderId>(() =>
    settings.defaultAudio === 'DUB'
      ? settings.preferredServerDub
      : settings.preferredServerSub
  );

  const anime = activePlayer ? getAnimeById(activePlayer.animeId) : undefined;
  const seasonData =
    anime?.seasons.find((s) => s.seasonNumber === activePlayer?.season) ??
    anime?.seasons[0];
  const episode =
    seasonData?.episodes.find((ep) => ep.number === activePlayer?.episodeNumber) ??
    seasonData?.episodes[0];

  const watchHistoryRef = useRef(watchHistory);
  watchHistoryRef.current = watchHistory;

  const initialResumeTime = useMemo(() => {
    if (!activePlayer || !anime) return 0;
    return getSavedResumeTime(
      watchHistoryRef.current,
      anime.id,
      activePlayer.season,
      activePlayer.episodeNumber
    );
  }, [activePlayer, anime]);

  if (!activePlayer || !anime || !episode) {
    return null;
  }

  const nextEpisode = seasonData?.episodes.find(
    (ep) => ep.number === episode.number + 1
  );

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        role="dialog"
        aria-modal="true"
        aria-label={`Now playing ${anime.title} ${episode.title}`}
        className="fixed inset-0 z-50 bg-black text-white select-none"
      >
        <AppleTVPlayer
          variant="fullscreen"
          anilistId={anime.id}
          title={anime.title}
          episodeNumber={episode.number}
          episodeLabel={`S${activePlayer.season} E${episode.number} · ${episode.title}`}
          posterUrl={episode.imageUrl || anime.heroUrl || anime.posterUrl}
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
              ? () => openPlayer(anime.id, activePlayer.season, nextEpisode.number)
              : undefined
          }
          onBack={closePlayer}
          backLabel="Close"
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
    </AnimatePresence>
  );
}
