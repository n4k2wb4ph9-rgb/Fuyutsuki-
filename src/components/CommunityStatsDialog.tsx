import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { fetchAniListFullStats, formatMinutesToDaysHours, type AniListFullStatsData } from '../utils/anilistStats';
import type { ExternalUserProfile } from '../utils/profileData';

type StatRow = { label: string; count: number; meanScore: number; minutesWatched: number; extra?: string };

function Breakdown({ title, rows }: { title: string; rows: StatRow[] }) {
  if (!rows.length) return null;
  return <section><h3 className="mb-2 text-base font-bold">{title}</h3><div className="divide-y divide-white/10 rounded-xl bg-white/[0.05] px-3">{rows.map((row, index) => <div key={`${row.label}-${index}`} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="min-w-0 break-words">{row.label}{row.extra && <span className="block text-xs text-white/55">{row.extra}</span>}</span><span className="shrink-0 text-right text-xs tabular-nums text-white/65">{row.count.toLocaleString()} titles{row.meanScore > 0 ? ` · ★ ${row.meanScore}` : ''}<br />{formatMinutesToDaysHours(row.minutesWatched).compactLabel}</span></div>)}</div></section>;
}

function FullStats({ stats }: { stats: AniListFullStatsData }) {
  const withLabel = <T extends { count: number; meanScore: number; minutesWatched: number }>(items: T[], label: (item: T) => string): StatRow[] => items.map((item) => ({ ...item, label: label(item) }));
  const overall = stats.overall;
  const cards: Array<[string, string | number]> = [
    ['Anime', overall.count], ['Episodes watched', overall.episodesWatched],
    ['Time watched', formatMinutesToDaysHours(overall.minutesWatched).compactLabel],
    ['Mean score', overall.meanScore || '—'], ['Score deviation', overall.standardDeviation || '—'],
    ['Manga chapters read', overall.chaptersRead],
  ];
  return <>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{cards.map(([label, value]) => <div key={label} className="rounded-xl border border-white/10 bg-white/[0.06] p-3"><p className="text-xs text-white/60">{label}</p><p className="mt-1 text-lg font-bold tabular-nums">{typeof value === 'number' ? value.toLocaleString() : value}</p></div>)}</div>
    <Breakdown title="Statuses" rows={withLabel(stats.statuses, (x) => x.label)} />
    <Breakdown title="Genres" rows={withLabel(stats.genres, (x) => x.genre)} />
    <Breakdown title="Tags" rows={withLabel(stats.tags, (x) => x.name)} />
    <Breakdown title="Formats" rows={withLabel(stats.formats, (x) => x.label)} />
    <Breakdown title="Lengths" rows={withLabel(stats.lengths, (x) => x.length)} />
    <Breakdown title="Studios" rows={withLabel(stats.studios, (x) => x.name)} />
    <Breakdown title="Voice actors" rows={stats.voiceActors.map((x) => ({ ...x, label: x.name, extra: `${x.characterCount} characters` }))} />
    <Breakdown title="Release years" rows={withLabel(stats.releaseYears, (x) => String(x.year))} />
    <Breakdown title="Start years" rows={withLabel(stats.startYears, (x) => String(x.year))} />
    <Breakdown title="Countries" rows={withLabel(stats.countries, (x) => x.label)} />
    <Breakdown title="Score distribution" rows={withLabel(stats.scores.filter((x) => x.count > 0), (x) => x.bucketLabel)} />
  </>;
}

export function CommunityStatsDialog({ profile, onClose }: { profile: ExternalUserProfile; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [stats, setStats] = useState<AniListFullStatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { dialogRef.current?.showModal(); }, []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setStats(null);
    fetchAniListFullStats({ username: profile.username }, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setStats(result); })
      .catch(() => { if (!controller.signal.aborted) setStats(null); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [profile.username, attempt]);
  return <dialog ref={dialogRef} onClose={onClose} aria-labelledby="community-stats-title" className="m-auto max-h-[85vh] w-[min(92vw,40rem)] overflow-y-auto community-stats-glass rounded-3xl border border-white/25 p-0 text-white shadow-2xl">
    <div className="sticky top-0 z-10 flex items-center justify-between gap-3 community-stats-glass-header border-b border-white/15 p-5"><div><h2 id="community-stats-title" className="text-xl font-extrabold">Anime statistics</h2><p className="text-xs text-white/60">{profile.username} · Public AniList data</p></div><button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close statistics" className="rounded-full bg-white/10 p-2.5"><X className="h-5 w-5" /></button></div>
    <div className="space-y-5 p-5">
      {loading ? <p role="status" className="text-sm text-white/65">Loading statistics…</p> : stats ? <FullStats stats={stats} /> : <><p className="text-sm text-white/70">Detailed statistics are unavailable. Showing the public summary instead.</p><div className="grid grid-cols-2 gap-2">{([['Watching', profile.stats.watchingCount], ['Completed', profile.stats.completedCount], ['Planning', profile.stats.planToWatchCount], ['Episodes watched', profile.stats.episodesWatched], ['Time watched', formatMinutesToDaysHours(profile.stats.minutesWatched).compactLabel], ['Mean score', profile.stats.meanScore ?? '—']] as const).map(([label, value]) => <div key={label} className="rounded-xl bg-white/[0.06] p-3"><p className="text-xs text-white/60">{label}</p><p className="mt-1 font-bold">{value}</p></div>)}</div><button type="button" onClick={() => setAttempt((value) => value + 1)} className="text-sm underline">Try again</button></>}
      {stats && <p className="text-xs text-white/50">Breakdowns reflect the public statistics returned by AniList; some categories may be limited.</p>}
    </div>
  </dialog>;
}
