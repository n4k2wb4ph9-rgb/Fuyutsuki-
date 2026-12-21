import { forwardRef, type VideoHTMLAttributes } from 'react';
import { buildProxiedSubtitleUrl, type SubtitleTrack } from '../api/stream';

export interface VideoPlayerProps
  extends Omit<VideoHTMLAttributes<HTMLVideoElement>, 'src' | 'children'> {
  videoUrl?: string;
  subtitles?: SubtitleTrack[] | null;
  defaultSubtitlesEnabled?: boolean;
  useSubtitleProxy?: boolean;
  onTrackRef?: (index: number, el: HTMLTrackElement | null) => void;
  onTrackLoad?: () => void;
}

export function filterEnglishSubtitles(
  subtitles?: SubtitleTrack[] | null
): SubtitleTrack[] {
  if (!Array.isArray(subtitles) || subtitles.length === 0) {
    return [];
  }
  return subtitles.filter((sub) => sub?.lang === 'English' && Boolean(sub?.url));
}

export const VideoPlayer = forwardRef<HTMLVideoElement, VideoPlayerProps>(
  function VideoPlayer(
    {
      videoUrl,
      subtitles,
      controls = true,
      defaultSubtitlesEnabled = true,
      useSubtitleProxy = true,
      onTrackRef,
      onTrackLoad,
      playsInline = true,
      crossOrigin,
      ...videoProps
    },
    ref
  ) {
    const hasSubtitles = Array.isArray(subtitles) && subtitles.length > 0;
    const englishSubtitles = hasSubtitles ? filterEnglishSubtitles(subtitles) : [];

    return (
      <video
        ref={ref}
        {...(videoUrl ? { src: videoUrl } : {})}
        {...(crossOrigin ? { crossOrigin } : {})}
        controls={controls}
        playsInline={playsInline}
        {...videoProps}
      >
        {englishSubtitles.length > 0 &&
          englishSubtitles.map((sub, index) => (
            <track
              key={sub.id ?? index}
              ref={onTrackRef ? (el) => onTrackRef(index, el) : undefined}
              kind="subtitles"
              src={buildProxiedSubtitleUrl(sub.url, {}, useSubtitleProxy)}
              srcLang="en"
              label="English"
              default={defaultSubtitlesEnabled && index === 0}
              onLoad={onTrackLoad}
            />
          ))}
      </video>
    );
  }
);

export default VideoPlayer;
