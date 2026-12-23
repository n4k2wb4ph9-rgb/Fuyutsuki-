import type { ExternalRatingMetrics } from '../utils/detailFormatters';

interface RatingMetricsRowProps {
  metrics: ExternalRatingMetrics;
  className?: string;
}

function TmdbBadgeIcon() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 flex-col justify-center leading-[0.82] font-black tracking-tight text-[#01B4E4]"
    >
      <span className="flex items-center gap-0.5 text-[7px] uppercase">
        <span>THE</span>
        <span className="inline-block h-[4px] w-[7px] rounded-full bg-[#01B4E4]" />
      </span>
      <span className="text-[7px] uppercase">MOVIE</span>
      <span className="flex items-center gap-0.5 text-[7px] uppercase">
        <span className="inline-block h-[4px] w-[8px] rounded-full bg-gradient-to-r from-[#90CEA1] to-[#01B4E4]" />
        <span>DB</span>
      </span>
    </span>
  );
}

function RottenTomatoesIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
      <circle cx="12" cy="13.2" r="8.2" fill="#FA320A" />
      <path
        d="M12 4.2c.8 1.5 2 2.2 3.8 2.4-1.5.8-2.6 1.4-3.8 2.8-1.2-1.4-2.3-2-3.8-2.8 1.8-.2 3-.9 3.8-2.4Z"
        fill="#22C55E"
      />
      <path
        d="M8.8 11.4c.5-.8 1.3-1.4 2.2-1.6"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="1.2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

function PopcornmeterIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[19px] w-[19px] shrink-0" aria-hidden="true">
      {/* Fluffed Yellow Popcorn Top */}
      <circle cx="8.8" cy="7.5" r="2.2" fill="#FACC15" />
      <circle cx="12" cy="6.2" r="2.4" fill="#FDE047" />
      <circle cx="15.2" cy="7.6" r="2.1" fill="#FACC15" />
      <circle cx="10.4" cy="8.8" r="2" fill="#FEF08A" />
      <circle cx="13.8" cy="8.9" r="2" fill="#FEF08A" />
      {/* Red & White Striped Bucket */}
      <path
        d="M6.4 9.5h11.2l-1.4 11.2a1.2 1.2 0 0 1-1.2 1H9a1.2 1.2 0 0 1-1.2-1L6.4 9.5Z"
        fill="#FFFFFF"
        stroke="#EA3815"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path d="M8.8 9.8l.7 11.4h1.9l-.3-11.4H8.8Z" fill="#EA3815" />
      <path d="M12.9 9.8l-.3 11.4h1.9l.7-11.4h-2.3Z" fill="#EA3815" />
      <path d="M6.2 9.5h11.6" stroke="#EA3815" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function hasValidScore(value?: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed !== '—' && trimmed !== '-' && trimmed !== 'N/A';
}

export function RatingMetricsRow({ metrics, className = '' }: RatingMetricsRowProps) {
  const showImdb = hasValidScore(metrics.imdb);
  const showTmdb = hasValidScore(metrics.tmdb);
  const showMal = hasValidScore(metrics.mal);
  const showRt = hasValidScore(metrics.rottenTomatoes);
  const showPopcorn = hasValidScore(metrics.popcornmeter);

  if (!showImdb && !showTmdb && !showMal && !showRt && !showPopcorn) {
    return null;
  }

  return (
    <div
      aria-label="External rating scores"
      data-testid="rating-metrics-row"
      className={`scrollbar-hide flex items-center gap-3 overflow-x-auto py-1 whitespace-nowrap sm:gap-4 ${className}`}
    >
      {/* IMDb (Yellow) */}
      {showImdb && (
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="inline-flex items-center rounded-md bg-[#F5C518] px-1.5 py-[2px] text-[10.5px] leading-none font-black tracking-tight text-black">
            IMDb
          </span>
          <span className="text-[14.5px] font-extrabold tracking-tight text-[#F5C518] tabular-nums sm:text-[15px]">
            {metrics.imdb}
          </span>
        </div>
      )}

      {/* TMDB (Blue) */}
      {showTmdb && (
        <div className="flex shrink-0 items-center gap-1.5">
          <TmdbBadgeIcon />
          <span className="text-[14.5px] font-extrabold tracking-tight text-[#01B4E4] tabular-nums sm:text-[15px]">
            {metrics.tmdb}
          </span>
        </div>
      )}

      {/* MyAnimeList (Blue) */}
      {showMal && (
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="inline-flex items-center rounded-md bg-[#2E51A2] px-1.5 py-[3px] text-[10px] leading-none font-black tracking-tight text-white">
            MAL
          </span>
          <span className="text-[14.5px] font-extrabold tracking-tight text-[#3B82F6] tabular-nums sm:text-[15px]">
            {metrics.mal}
          </span>
        </div>
      )}

      {/* Rotten Tomatoes (Red Tomato) */}
      {showRt && (
        <div className="flex shrink-0 items-center gap-1">
          <RottenTomatoesIcon />
          <span className="text-[14.5px] font-extrabold tracking-tight text-[#FA320A] tabular-nums sm:text-[15px]">
            {`${metrics.rottenTomatoes.replace(/%$/, '')}%`}
          </span>
        </div>
      )}

      {/* Popcornmeter (Popcorn Bucket) */}
      {showPopcorn && (
        <div className="flex shrink-0 items-center gap-1 pr-2 sm:pr-0">
          <PopcornmeterIcon />
          <span className="text-[14.5px] font-extrabold tracking-tight text-[#FA320A] tabular-nums sm:text-[15px]">
            {`${metrics.popcornmeter.replace(/%$/, '')}%`}
          </span>
        </div>
      )}
    </div>
  );
}
