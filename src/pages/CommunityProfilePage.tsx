import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ExternalLink, Info, Play, Share2 } from 'lucide-react';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { AmbientColorBackdrop } from '../components/AmbientColorBackdrop';
import { CommunityShelf } from '../components/CommunityShelf';
import { useAppState } from '../context/AppStateContext';
import { getInitials } from '../utils/libraryData';
import { stripHtmlTags } from '../utils/catalog';
import { buildCommunityProfileSections } from '../utils/communityProfile';
import { extractPaletteFromImageUrl, resolveProfileBackgroundState } from '../utils/profileColor';
import { fetchAniListPublicProfile, type ExternalUserProfile } from '../utils/profileData';
import type { AnimeEntry } from '../data/mockData';

const shelfClass = 'scrollbar-hide -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0';
const titleClass = 'mb-3 text-2xl font-extrabold tracking-tight text-white';

function AnimeShelf({ id, title, items }: { id: string; title: string; items: AnimeEntry[] }) {
  if (!items.length) return null;
  return (
    <section id={id} aria-label={title} className="scroll-mt-24">
      <h2 className={titleClass}>{title}</h2>
      <div className={shelfClass}>
        {items.map((anime) => (
          <Link key={anime.id} to={`/anime/${anime.id}`} state={{ anime }} className="group w-[162px] shrink-0 sm:w-[186px]">
            <div className="aspect-square overflow-hidden rounded-xl bg-black/40 shadow-lg ring-1 ring-white/12">
              <ArtworkDisplay imageUrl={anime.posterUrl || anime.heroUrl} alt={anime.title} artTheme={anime.artTheme} className="transition-transform duration-300 group-hover:scale-105" />
            </div>
            <p className="mt-2 truncate text-sm font-semibold">{anime.title}</p>
            <p className="truncate text-xs text-white/60">{[anime.studio, anime.releaseYear].filter(Boolean).join(' · ')}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}

function PublicProfile({ profile }: { profile: ExternalUserProfile }) {
  const navigate = useNavigate();
  const { settings, showToast } = useAppState();
  const data = useMemo(() => buildCommunityProfileSections(profile), [profile]);
  const heroAnime = data.pool[0];
  const background = useMemo(() => resolveProfileBackgroundState({
    externalBannerUrl: profile.bannerUrl,
    topAnimeHeroUrl: heroAnime?.heroUrl,
    topAnimeBannerImage: heroAnime?.bannerImage,
    topAnimePosterUrl: heroAnime?.posterUrl,
    topAnimeCoverColor: heroAnime?.coverColor,
    topAnimeAccent: heroAnime?.artTheme?.accent,
  }), [profile.bannerUrl, heroAnime]);
  const [palette, setPalette] = useState(background.initialPalette);
  const [avatarFailed, setAvatarFailed] = useState(false);
  useEffect(() => {
    setPalette(background.initialPalette);
    if (!background.heroImageUrl) return;
    let cancelled = false;
    extractPaletteFromImageUrl(background.heroImageUrl, background.initialPalette).then((value) => {
      if (!cancelled) setPalette(value);
    });
    return () => { cancelled = true; };
  }, [background]);
  useEffect(() => setAvatarFailed(false), [profile.avatarUrl]);

  const shareProfile = async () => {
    try {
      if (navigator.share) await navigator.share({ title: `${profile.username} on AniList`, url: window.location.href });
      else if (navigator.clipboard) { await navigator.clipboard.writeText(window.location.href); showToast('Profile link copied'); }
      else showToast('Sharing is not available on this device');
    } catch { /* A dismissed share sheet is not an error. */ }
  };

  return (
    <div className="relative isolate min-h-screen overflow-x-hidden bg-black pb-32 text-white">
      <AmbientColorBackdrop enabled={settings.dynamicAmbientColors} intensity={settings.ambientColorIntensity} colorGradient={`linear-gradient(180deg, ${palette.topGlow} 0px, ${palette.topGlow} 360px, ${palette.midGlow} 820px, ${palette.bottomBg} 1500px, ${palette.deepBg} 100%)`} testId="community-profile-ambient" />
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 bg-gradient-to-b from-black/40 via-black/10 to-transparent">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 pt-[max(env(safe-area-inset-top),0.85rem)] pb-4 sm:px-8">
          <button type="button" onClick={() => window.history.length > 1 ? navigate(-1) : navigate('/profile')} aria-label="Go back" className="liquid-glass-ios26-button pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full"><ChevronLeft className="h-6 w-6" /></button>
          <button type="button" onClick={shareProfile} aria-label="Share profile" className="liquid-glass-ios26-button pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full"><Share2 className="h-5 w-5" /></button>
        </div>
      </header>
      <section className="relative z-10">
        <div className="relative mx-auto h-[370px] w-full max-w-4xl sm:h-[450px]" style={{ maskImage: 'linear-gradient(to bottom, black 0%, black 30%, rgba(0,0,0,.72) 52%, rgba(0,0,0,.24) 72%, transparent 93%)', WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 30%, rgba(0,0,0,.72) 52%, rgba(0,0,0,.24) 72%, transparent 93%)' }}>
          {background.heroImageUrl ? <img src={background.heroImageUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover object-[50%_20%]" /> : <div className="h-full w-full" style={{ background: `radial-gradient(circle at 50% 25%, ${palette.accentHex}55, transparent 70%)` }} />}
        </div>
        <div className="relative z-10 mx-auto -mt-28 flex max-w-3xl flex-col items-center px-4 text-center sm:-mt-32">
          <h1 className="mt-2.5 max-w-full break-words text-4xl font-black uppercase tracking-tight drop-shadow-[0_4px_16px_rgba(0,0,0,0.45)] sm:text-5xl md:text-6xl">{profile.username}</h1>
          <span className="mt-2 rounded-full border border-[#02A9FF]/40 bg-[#02A9FF]/25 px-3 py-1 text-xs font-bold text-sky-300">AniList</span>
          <div className="mt-5 flex items-center justify-center gap-7 sm:gap-9">
            <a href="#profile-statistics" aria-label="View watch statistics" className="flex h-12 w-12 items-center justify-center rounded-full border border-white/18 bg-white/14 text-white shadow-lg backdrop-blur-xl"><Info className="h-5 w-5" /></a>
            <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-white/85 bg-[#1C1C1E] text-xl font-black shadow-[0_14px_36px_rgba(0,0,0,0.55)] ring-4 ring-black/20 sm:h-[88px] sm:w-[88px]">
              {profile.avatarUrl && !avatarFailed ? <img src={profile.avatarUrl} alt={`${profile.username} profile picture`} referrerPolicy="no-referrer" onError={() => setAvatarFailed(true)} className="h-full w-full object-cover" /> : getInitials(profile.username)}
            </div>
            <a href={`https://anilist.co/user/${encodeURIComponent(profile.username)}/`} target="_blank" rel="noreferrer" aria-label={`View ${profile.username} on AniList`} className="flex h-12 w-12 items-center justify-center rounded-full border border-white/18 bg-white/14 text-white shadow-lg backdrop-blur-xl"><ExternalLink className="h-5 w-5" /></a>
          </div>
        </div>
      </section>
      <main className="relative z-10 mx-auto mt-7 max-w-5xl space-y-9 px-4 sm:px-8">
        {profile.about && <section><h2 className={titleClass}>About</h2><p className="text-sm leading-relaxed text-white/75">{stripHtmlTags(profile.about)}</p></section>}
        <section id="profile-statistics" aria-label="Anime statistics" className="grid scroll-mt-24 grid-cols-2 gap-3 sm:grid-cols-4">
          {([['Watching', profile.stats.watchingCount], ['Completed', profile.stats.completedCount], ['Episodes', profile.stats.episodesWatched], ['Mean score', profile.stats.meanScore ?? '—']] as const).map(([label, value]) => <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.07] p-4"><p className="text-xs text-white/60">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>)}
        </section>
        {profile.publicDataIncomplete && <p role="status" className="text-sm text-white/65">Some public anime lists could not be loaded.</p>}
        {data.topAnime.length > 0 && <section aria-label="Top Anime"><h2 className={titleClass}>Top Anime</h2><div className="divide-y divide-white/10">{data.topAnime.map((anime) => <Link key={anime.id} to={`/anime/${anime.id}`} state={{ anime }} className="flex items-center gap-3.5 py-3"><div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-black/40"><ArtworkDisplay imageUrl={anime.posterUrl || anime.heroUrl} alt={anime.title} artTheme={anime.artTheme} /></div><div className="min-w-0"><p className="truncate text-sm font-bold">{anime.title}</p><p className="truncate text-xs text-white/60">{[anime.studio, anime.releaseYear].filter(Boolean).join(' · ')}</p></div></Link>)}</div></section>}
        {data.franchises.length > 0 && <section aria-label="Franchises"><h2 className={titleClass}>Franchises</h2><div className={shelfClass}>{data.franchises.map((franchise) => <Link key={franchise.id} to={`/anime/${franchise.primaryAnime.id}`} state={{ anime: franchise.primaryAnime }} className="w-[162px] shrink-0 sm:w-[186px]"><div className="aspect-square overflow-hidden rounded-xl bg-black/40 ring-1 ring-white/12"><ArtworkDisplay imageUrl={franchise.coverUrl} alt={franchise.name} artTheme={franchise.primaryAnime.artTheme} /></div><p className="mt-2 truncate text-sm font-semibold">{franchise.name}</p><p className="text-xs text-white/60">{franchise.entryCount} {franchise.entryCount === 1 ? 'Title' : 'Entries'}</p></Link>)}</div></section>}
        <AnimeShelf id="profile-movies" title="Movies & OVAs" items={data.movies} />
        {data.trailers.length > 0 && <section aria-label="Trailers & Openings"><h2 className={titleClass}>Trailers &amp; Openings</h2><div className={shelfClass}>{data.trailers.slice(0, 8).map((anime) => { const trailer = anime.trailers!.find((item) => item.url)!; return <a key={anime.id} href={trailer.url} target="_blank" rel="noreferrer" className="w-[290px] shrink-0"><div className="relative aspect-video overflow-hidden rounded-xl bg-black/40"><ArtworkDisplay imageUrl={trailer.thumbnailUrl || anime.bannerImage || anime.posterUrl} alt={trailer.title} artTheme={anime.artTheme} /><span className="absolute right-3 bottom-3 rounded-full bg-black/70 p-2"><Play className="h-5 w-5 fill-current" /></span></div><p className="mt-2 truncate text-sm font-semibold">{trailer.title}</p></a>; })}</div></section>}
        {data.lists.length > 0 && <section aria-label="Anime lists"><h2 className={titleClass}>Anime Lists</h2><div className={shelfClass}>{data.lists.map((list) => <a key={list.id} href={`#profile-${list.id}`} className="w-[170px] shrink-0 sm:w-[196px]"><div className="overflow-hidden rounded-xl bg-black/40 ring-1 ring-white/12"><div className={`flex h-16 flex-col justify-between px-3 py-2 text-[#0F172A] ${list.color}`}><span className="self-end text-[10px] font-extrabold uppercase">AniList</span><span className="text-sm font-black">{list.kicker}</span></div><div className="aspect-square"><ArtworkDisplay imageUrl={list.items[0].posterUrl || list.items[0].heroUrl} alt={list.title} artTheme={list.items[0].artTheme} /></div></div><p className="mt-2 truncate text-sm font-semibold">{list.title}</p><p className="text-xs text-white/60">{list.items.length} loaded titles</p></a>)}</div></section>}
        <AnimeShelf id="profile-favorites" title="Favorites" items={data.favorites} />
        <AnimeShelf id="profile-watching" title="Currently Watching" items={data.watching} />
        <AnimeShelf id="profile-plan" title="Plan to Watch" items={data.planToWatch} />
        <AnimeShelf id="profile-completed" title="Completed Masterpieces" items={data.completed} />
        {data.genres.length > 0 && <section aria-label="Favorite Genres"><h2 className={titleClass}>Favorite Genres</h2><div className={shelfClass}>{data.genres.map((genre) => <Link key={genre.slug} to={`/genre/${encodeURIComponent(genre.slug)}`} className="w-[162px] shrink-0 sm:w-[186px]"><div className="relative aspect-square overflow-hidden rounded-xl bg-black/40 ring-1 ring-white/12"><ArtworkDisplay imageUrl={genre.coverUrl} alt={genre.genre} artTheme={genre.artTheme} /><div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" /><span className="absolute bottom-3 left-3 font-extrabold">{genre.genre}</span></div><p className="mt-2 truncate text-sm font-semibold">{genre.genre} Collection</p><p className="text-xs text-white/60">{genre.count} titles</p></Link>)}</div></section>}
        {!data.pool.length && <p className="text-sm text-white/65">No public anime lists are available for this profile.</p>}
        <CommunityShelf />
      </main>
    </div>
  );
}

/** Public accounts are read-only and never reuse or alter the signed-in user's data. */
export function CommunityProfilePage() {
  const { username = '' } = useParams();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<ExternalUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setProfile(null);
    fetchAniListPublicProfile(username, undefined, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setProfile(result); })
      .catch(() => { if (!controller.signal.aborted) setProfile(null); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [username, attempt]);
  if (loading) return <div className="min-h-screen bg-black p-8 text-white/70" role="status">Loading AniList profile…</div>;
  if (!profile) return <div className="min-h-screen bg-black p-8 text-white"><button onClick={() => window.history.length > 1 ? navigate(-1) : navigate('/profile')} className="mb-6 underline">Go back</button><h1 className="text-2xl font-bold">Profile unavailable</h1><p className="mt-2 text-white/65">This AniList profile could not be loaded. Please try again.</p><button type="button" className="mt-4 underline" onClick={() => setAttempt((n) => n + 1)}>Try again</button></div>;
  return <PublicProfile key={profile.username} profile={profile} />;
}
