import { sanitizeEmbedUrl } from '../api/stream';

export interface AnimePlayerProps {
  episodeUrl: string;
  title?: string;
  cropHeader?: boolean;
  className?: string;
}

export function AnimePlayer({
  episodeUrl,
  title = 'Anime External Player',
  cropHeader = true,
  className = 'h-screen',
}: AnimePlayerProps) {
  const safeUrl = sanitizeEmbedUrl(episodeUrl);

  if (!safeUrl) {
    return (
      <div
        className={`relative flex w-full items-center justify-center overflow-hidden bg-black text-sm text-white/70 ${className}`}
      >
        Invalid or unsupported player URL.
      </div>
    );
  }

  return (
    <div className={`relative w-full overflow-hidden bg-black ${className}`}>
      <iframe
        src={safeUrl}
        title={title}
        className={`absolute left-0 w-full border-0 bg-black ${
          cropHeader ? '-top-[120px] h-[calc(100%+120px)]' : 'top-0 h-full'
        }`}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        referrerPolicy="no-referrer"
      />
    </div>
  );
}

export default AnimePlayer;
