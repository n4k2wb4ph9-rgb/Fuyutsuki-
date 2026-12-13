import { forwardRef, type VideoHTMLAttributes } from 'react';
import type { SubtitleTrack } from '../api/stream';

export interface VideoPlayerProps
  extends Omit<VideoHTMLAttributes<HTMLVideoElement>, 'src' | 'children'> {
  videoUrl?: string;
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
      playsInline = true,
      crossOrigin,
      ...videoProps
    },
    ref
  ) {
    return (
      <video
        ref={ref}
        {...(videoUrl ? { src: videoUrl } : {})}
        {...(crossOrigin ? { crossOrigin } : {})}
        controls={false}
        playsInline={playsInline}
        {...videoProps}
      />
    );
  }
);

export default VideoPlayer;
