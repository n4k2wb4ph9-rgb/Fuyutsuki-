import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ExternalLink } from 'lucide-react';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { getInitials } from '../utils/libraryData';
import { stripHtmlTags } from '../utils/catalog';
import { fetchAniListPublicProfile, type ExternalUserProfile } from '../utils/profileData';
import type { AnimeEntry } from '../data/mockData';

function AnimeShelf({ title, items }: { title: string; items?: AnimeEntry[] }) {
  if (!items?.length) return null;
  return (
    <section aria-label={title}>
      <h2 className="mb-3 text-2xl font-extrabold">{title}</h2>
      <div className="scrollbar-hide flex gap-4 overflow-x-auto pb-3">
        {items.map((anime) => (
          <Link key={anime.id} to={`/anime/${anime.id}`} state={{ anime }} className="w-32 shrink-0">
            <div className="aspect-[2/3] overflow-hidden rounded-xl bg-white/10">
              <ArtworkDisplay imageUrl={anime.posterUrl || anime.heroUrl} alt={anime.title} artTheme={anime.artTheme} />
            </div>
            <p className="mt-2 line-clamp-2 text-sm font-semibold">{anime.title}</p>
          </Link>
        ))}
      </div>
    </section>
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

  return (
    <div className="min-h-screen bg-[#090c12] pb-20 text-white">
      <header className="relative h-56 overflow-hidden bg-[#162431] sm:h-72">
        {profile?.bannerUrl && <img src={profile.bannerUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090c12] via-black/20 to-black/40" />
        <button type="button" onClick={() => window.history.length > 1 ? navigate(-1) : navigate('/profile')} aria-label="Go back" className="liquid-glass-ios26-button absolute left-4 top-4 flex h-11 w-11 items-center justify-center rounded-full sm:left-8 sm:top-5">
          <ChevronLeft className="h-6 w-6" />
        </button>
      </header>
      <main className="relative mx-auto -mt-16 max-w-5xl space-y-9 px-4 sm:px-8">
        {loading ? <p role="status" className="py-10 text-white/70">Loading AniList profile…</p> : !profile ? (
          <div className="py-10">
            <h1 className="text-2xl font-bold">Profile unavailable</h1>
            <p className="mt-2 text-white/65">This AniList profile could not be loaded. Please try again.</p>
            <button type="button" className="mt-4 underline" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
          </div>
        ) : (
          <>
            <section>
              <div className="flex items-end gap-4">
                <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white/20 bg-[#263543] text-3xl font-bold">
                  {profile.avatarUrl ? <img src={profile.avatarUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : getInitials(profile.username)}
                </div>
                <div className="min-w-0 pb-1">
                  <p className="text-sm text-white/65">AniList community</p>
                  <h1 className="break-words text-3xl font-black sm:text-4xl">{profile.username}</h1>
                  <a href={`https://anilist.co/user/${encodeURIComponent(profile.username)}/`} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm text-sky-300">View on AniList <ExternalLink className="h-3.5 w-3.5" /></a>
                </div>
              </div>
              {profile.about && <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-white/75">{stripHtmlTags(profile.about)}</p>}
            </section>
            <section aria-label="Anime statistics" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['Watching', profile.stats.watchingCount],
                ['Completed', profile.stats.completedCount],
                ['Episodes', profile.stats.episodesWatched],
                ['Mean score', profile.stats.meanScore ?? '—'],
              ].map(([label, value]) => <div key={label} className="rounded-2xl bg-white/[0.07] p-4"><p className="text-xs text-white/60">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>)}
            </section>
            {profile.publicDataIncomplete && <p className="text-sm text-white/60">Some public anime lists could not be loaded.</p>}
            <AnimeShelf title="Favorites" items={profile.favorites} />
            <AnimeShelf title="Watching" items={profile.watching} />
            <AnimeShelf title="Completed" items={profile.completed} />
          </>
        )}
      </main>
    </div>
  );
}
