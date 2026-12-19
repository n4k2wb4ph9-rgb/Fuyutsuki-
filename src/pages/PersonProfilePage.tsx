import { useEffect, useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { fetchStaffProfile } from '../api/anilist';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { useAnimeTitleResolver } from '../components/AnimeTitleText';
import { useAppState } from '../context/AppStateContext';
import type { ArtTheme, CastMember } from '../data/mockData';
import {
  categorizeActorFilmography,
  type ActorFilmographyItem,
  type StaffProfileData,
} from '../utils/castFilmography';

const DEFAULT_THEME: ArtTheme = {
  from: '#0f172a',
  via: '#1e1b4b',
  to: '#09090b',
  accent: '#0A84FF',
  motif: 'aurora',
};

interface PersonLocationState {
  member?: CastMember;
  fromAnimeId?: string;
  fromTitle?: string;
}

export function PersonProfilePage() {
  const getAnimeTitle = useAnimeTitleResolver();
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { catalogMap, trendingAnime } = useAppState();

  const routeState = (location.state as PersonLocationState | null) ?? null;
  const queryName = searchParams.get('name') || '';
  const initialName = routeState?.member?.name || queryName || 'Cast & Crew';

  const numericId = id && /^\d+$/.test(id) ? Number(id) : routeState?.member?.staffId;
  const personKey = numericId && numericId > 0 ? String(numericId) : 'lookup';

  const [profile, setProfile] = useState<StaffProfileData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;
    setLoading(true);

    fetchStaffProfile(
      {
        staffId: numericId,
        name: routeState?.member?.name || queryName,
      },
      controller.signal
    )
      .then((res) => {
        if (!mounted) return;
        if (res) {
          setProfile(res);
          setLoading(false);
          return;
        }

        // Local catalog fallback if remote query had no matches
        const targetLower = (routeState?.member?.name || queryName).trim().toLowerCase();
        const pool = [...trendingAnime, ...Object.values(catalogMap)];
        const matchedWorks: ActorFilmographyItem[] = [];
        for (const entry of pool) {
          const hit = (entry.cast ?? []).find(
            (c) =>
              (numericId && c.staffId === numericId) ||
              (targetLower && c.name.trim().toLowerCase() === targetLower)
          );
          if (hit) {
            matchedWorks.push({
              id: entry.id,
              title: entry.title,
              subtitle: entry.genres[0] || entry.genre || 'Anime',
              format: entry.rawFormat || entry.mediaFormat || 'TV',
              genres: entry.genres,
              posterUrl: entry.posterUrl,
              bannerImage: entry.bannerImage,
              releaseYear: entry.releaseYear,
              averageScore: entry.averageScore,
              characterName: hit.character,
            });
          }
        }
        setProfile({
          staffId: numericId,
          name: initialName,
          occupations: [],
          works: matchedWorks,
        });
        setLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        setLoading(false);
      });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [numericId, queryName, routeState?.member?.name, initialName]);

  const actorName = profile?.name || initialName;
  const categories = categorizeActorFilmography(profile?.works ?? []);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else if (routeState?.fromAnimeId) {
      navigate(`/anime/${routeState.fromAnimeId}`);
    } else {
      navigate('/');
    }
  };

  return (
    <div className="min-h-screen bg-black pb-24 text-white">
      {/* Top Header with Back Button & Centered Actor Name */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-black/80 px-4 py-3.5 backdrop-blur-2xl sm:px-8 sm:py-4">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Go back"
          className="liquid-glass-ios26-button flex h-11 w-11 items-center justify-center rounded-full text-white transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
        >
          <ChevronLeft className="h-5 w-5 -translate-x-[1px] stroke-[2.4]" aria-hidden="true" />
        </button>

        <h1 className="truncate px-3 text-center text-[17px] font-bold tracking-tight text-white sm:text-xl">
          {actorName}
        </h1>

        <div className="w-11 shrink-0" aria-hidden="true" />
      </header>

      <main className="mx-auto max-w-5xl px-5 pt-3 sm:px-8 sm:pt-5">
        {loading ? (
          <div className="space-y-9" aria-label="Loading filmography">
            {['Shows', 'Movies'].map((label) => (
              <section key={label}>
                <div className="mb-3.5 h-7 w-32 animate-pulse rounded bg-white/15" />
                <div className="flex gap-3 overflow-hidden">
                  {Array.from({ length: 5 }, (_, idx) => (
                    <div
                      key={idx}
                      className="aspect-[2/3] w-[118px] shrink-0 animate-pulse rounded-[14px] bg-[#1C1C1E] sm:w-[152px]"
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : categories.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-base font-semibold text-white/80">
              No filmography titles found for {actorName}.
            </p>
            <button
              type="button"
              onClick={handleBack}
              className="mt-4 rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
            >
              Go Back
            </button>
          </div>
        ) : (
          <div className="space-y-9">
            {categories.map((category) => {
              const categoryUrl = `/person/${personKey}/category/${category.slug}?name=${encodeURIComponent(
                actorName
              )}`;
              return (
                <section key={category.slug} aria-labelledby={`cat-heading-${category.slug}`}>
                  <Link
                    to={categoryUrl}
                    state={{
                      actorName,
                      category,
                    }}
                    className="group mb-3.5 inline-flex items-center gap-1 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                  >
                    <h2
                      id={`cat-heading-${category.slug}`}
                      className="text-xl font-bold tracking-tight text-white transition-colors group-hover:text-[#0A84FF] sm:text-2xl"
                    >
                      {category.title}
                    </h2>
                    <ChevronRight
                      className="h-5 w-5 stroke-[2.6] text-white/55 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0A84FF]"
                      aria-hidden="true"
                    />
                  </Link>

                  <div className="scrollbar-hide -mx-5 flex gap-3 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8">
                    {category.items.map((work) => (
                      <motion.div
                        key={`${category.slug}-${work.id}`}
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.96 }}
                        className="w-[118px] shrink-0 sm:w-[152px]"
                      >
                        <Link
                          to={`/anime/${work.id}`}
                          aria-label={getAnimeTitle(work)}
                          className="block focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                        >
                          <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[14px] bg-[#1C1C1E]">
                            <ArtworkDisplay
                              imageUrl={work.posterUrl}
                              alt={getAnimeTitle(work)}
                              title={work.posterUrl ? undefined : getAnimeTitle(work)}
                              anime={work}
                              artTheme={DEFAULT_THEME}
                              variant="poster"
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <p className="mt-2 line-clamp-2 text-xs font-semibold text-white/85">
                            {getAnimeTitle(work)}
                          </p>
                        </Link>
                      </motion.div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
