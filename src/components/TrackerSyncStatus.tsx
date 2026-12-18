import type { ProviderSyncResult } from '../services/tracking';

function glyph(result: ProviderSyncResult): string {
  switch (result) {
    case 'ok':
      return '✓';
    case 'error':
      return '!';
    case 'needs_reauth':
      return '↻';
    case 'skipped':
    default:
      return '·';
  }
}

function color(result: ProviderSyncResult): string {
  switch (result) {
    case 'ok':
      return 'text-emerald-400';
    case 'error':
      return 'text-rose-400';
    case 'needs_reauth':
      return 'text-amber-400';
    default:
      return 'text-white/45';
  }
}

export function TrackerSyncStatus({
  anilist,
  mal,
  kitsu,
  className = '',
}: {
  anilist: ProviderSyncResult;
  mal: ProviderSyncResult;
  kitsu: ProviderSyncResult;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium tracking-wide ${className}`}
      aria-label="Tracker sync status"
    >
      <span className={color(anilist)}>AniList {glyph(anilist)}</span>
      <span className="text-white/25">·</span>
      <span className={color(mal)}>MAL {glyph(mal)}</span>
      <span className="text-white/25">·</span>
      <span className={color(kitsu)}>Kitsu {glyph(kitsu)}</span>
    </div>
  );
}
