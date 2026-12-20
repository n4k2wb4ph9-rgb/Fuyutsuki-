import {
  buildExternalAnimeUrls,
  type ExternalRatingMetrics,
} from '../utils/detailFormatters';

interface RatingMetricsRowProps {
  metrics: ExternalRatingMetrics;
  malId?: number | null;
  anilistId?: number | null;
  className?: string;
}

const LIQUID_GLASS_BADGE_CLASS =
  'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold backdrop-blur-md bg-white/[0.08] border border-white/15 shadow-sm';

const LINK_INTERACTION_CLASS =
  'hover:bg-white/15 transition active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF]';

function TmdbBadgeIcon() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 flex-col justify-center leading-[0.82] font-black tracking-tight text-[#01B4E4]"
    >
      <span className="flex items-center gap-0.5 text-[6.5px] uppercase">
        <span>THE</span>
        <span className="inline-block h-[3.5px] w-[6px] rounded-full bg-[#01B4E4]" />
      </span>
      <span className="text-[6.5px] uppercase">MOVIE</span>
      <span className="flex items-center gap-0.5 text-[6.5px] uppercase">
        <span className="inline-block h-[3.5px] w-[7px] rounded-full bg-gradient-to-r from-[#90CEA1] to-[#01B4E4]" />
        <span>DB</span>
      </span>
    </span>
  );
}

function RottenTomatoesIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[16px] w-[16px] shrink-0" aria-hidden="true">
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
    <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] shrink-0" aria-hidden="true">
      <circle cx="8.8" cy="7.5" r="2.2" fill="#FACC15" />
      <circle cx="12" cy="6.2" r="2.4" fill="#FDE047" />
      <circle cx="15.2" cy="7.6" r="2.1" fill="#FACC15" />
      <circle cx="10.4" cy="8.8" r="2" fill="#FEF08A" />
      <circle cx="13.8" cy="8.9" r="2" fill="#FEF08A" />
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

function AniListIcon() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] bg-[#1E293B] ring-1 ring-[#6366F1]/40"
    >
      <svg viewBox="0 0 24 24" className="h-[13px] w-[13px]" fill="none">
        <path
          d="M8.1 4.5 3.6 19.5h3.1l1-3.3h4.5l1 3.3h3.1L11.8 4.5H8.1Zm.4 9 1.5-5.1 1.5 5.1H8.5Z"
          fill="#FFFFFF"
        />
        <path
          d="M14.7 4.5v15h6.1v-2.8h-3V4.5h-3.1Z"
          fill="#38BDF8"
        />
      </svg>
    </span>
  );
}

export function RatingMetricsRow({
  metrics,
  malId,
  anilistId,
  className = '',
}: RatingMetricsRowProps) {
  const { malUrl, anilistUrl } = buildExternalAnimeUrls({ malId, anilistId });

  const hasAny = Boolean(
    metrics.imdb ||
      metrics.tmdb ||
      metrics.rottenTomatoes ||
      metrics.popcornmeter ||
      metrics.mal ||
      metrics.anilist
  );

  if (!hasAny) {
    return null;
  }

  return (
    <div
      aria-label="External rating scores"
      data-testid="rating-metrics-row"
      className={`flex flex-wrap items-center gap-1.5 py-1 sm:gap-2 ${className}`}
    >
      {/* 1. IMDb (Yellow) */}
      {metrics.imdb && (
        <div
          data-testid="rating-badge-imdb"
          className={LIQUID_GLASS_BADGE_CLASS}
        >
          <span className="inline-flex items-center rounded-[4px] bg-[#F5C518] px-1.5 py-[2px] text-[10px] leading-none font-black tracking-tight text-black">
            IMDb
          </span>
          <span className="text-[13px] font-extrabold tracking-tight text-[#F5C518] tabular-nums">
            {metrics.imdb}
          </span>
        </div>
      )}

      {/* 2. TMDB (Teal / Cyan) */}
      {metrics.tmdb && (
        <div
          data-testid="rating-badge-tmdb"
          className={LIQUID_GLASS_BADGE_CLASS}
        >
          <TmdbBadgeIcon />
          <span className="text-[13px] font-extrabold tracking-tight text-[#01B4E4] tabular-nums">
            {metrics.tmdb}
          </span>
        </div>
      )}

      {/* 3. Rotten Tomatoes (Red Tomato) */}
      {metrics.rottenTomatoes && (
        <div
          data-testid="rating-badge-rt"
          className={LIQUID_GLASS_BADGE_CLASS}
        >
          <RottenTomatoesIcon />
          <span className="text-[13px] font-extrabold tracking-tight text-[#FA320A] tabular-nums">
            {metrics.rottenTomatoes}
          </span>
        </div>
      )}

      {/* 4. Popcornmeter (Popcorn Bucket + Orange/Red score) */}
      {metrics.popcornmeter && (
        <div
          data-testid="rating-badge-popcorn"
          className={LIQUID_GLASS_BADGE_CLASS}
        >
          <PopcornmeterIcon />
          <span className="text-[13px] font-extrabold tracking-tight text-[#FF6B35] tabular-nums">
            {metrics.popcornmeter}
          </span>
        </div>
      )}

      {/* 5. MyAnimeList (Clickable Blue Liquid Glass Badge) */}
      {metrics.mal &&
        (malUrl ? (
          <a
            href={malUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="rating-badge-mal"
            aria-label={`View on MyAnimeList (Score ${metrics.mal})`}
            className={`${LIQUID_GLASS_BADGE_CLASS} ${LINK_INTERACTION_CLASS}`}
          >
            <span className="inline-flex items-center rounded-[4px] bg-[#2E51A2] px-1.5 py-[2.5px] text-[9.5px] leading-none font-black tracking-tight text-white">
              MAL
            </span>
            <span className="text-[13px] font-extrabold tracking-tight text-[#60A5FA] tabular-nums">
              {metrics.mal}
            </span>
          </a>
        ) : (
          <div
            data-testid="rating-badge-mal"
            className={LIQUID_GLASS_BADGE_CLASS}
          >
            <span className="inline-flex items-center rounded-[4px] bg-[#2E51A2] px-1.5 py-[2.5px] text-[9.5px] leading-none font-black tracking-tight text-white">
              MAL
            </span>
            <span className="text-[13px] font-extrabold tracking-tight text-[#60A5FA] tabular-nums">
              {metrics.mal}
            </span>
          </div>
        ))}

      {/* 6. AniList (Clickable Indigo/Blue Liquid Glass Badge) */}
      {metrics.anilist &&
        (anilistUrl ? (
          <a
            href={anilistUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="rating-badge-anilist"
            aria-label={`View on AniList (Score ${metrics.anilist})`}
            className={`${LIQUID_GLASS_BADGE_CLASS} ${LINK_INTERACTION_CLASS}`}
          >
            <AniListIcon />
            <span className="text-[13px] font-extrabold tracking-tight text-[#818CF8] tabular-nums">
              {metrics.anilist}
            </span>
          </a>
        ) : (
          <div
            data-testid="rating-badge-anilist"
            className={LIQUID_GLASS_BADGE_CLASS}
          >
            <AniListIcon />
            <span className="text-[13px] font-extrabold tracking-tight text-[#818CF8] tabular-nums">
              {metrics.anilist}
            </span>
          </div>
        ))}
    </div>
  );
}
