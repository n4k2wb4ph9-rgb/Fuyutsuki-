import { useEffect, useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { ChevronLeft, MoreHorizontal } from 'lucide-react';
import { fetchStaffProfile } from '../api/anilist';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import {
  AnimeTitleText,
  useAnimeTitleResolver,
} from '../components/AnimeTitleText';
import { useAppState } from '../context/AppStateContext';
import type { ArtTheme } from '../data/mockData';
import {
  categorizeActorFilmography,
  type ActorFilmographyCategory,
  type ActorFilmographyItem,
} from '../utils/castFilmography';

const DEFAULT_THEME: ArtTheme = {
  from: '#0f172a',
  via: '#1e1b4b',
  to: '#09090b',
  accent: '#0A84FF',
  motif: 'aurora',
};

const CATEGORY_TITLES: Record<string, string> = {
  shows: 'Shows',
  'kids-family': 'Kids & Family',
  movies: 'Movies',
};

interface CategoryLocationState {
  actorName?: string;
  category?: ActorFilmographyCategory;
}

export function PersonCategoryPage() {
  const getAnimeTitle = useAnimeTitleResolver();
  const { id, category } = useParams<{ id: string; category: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { isInLibrary, toggleLibrary, showToast } = useAppState();

  const routeState = (location.state as CategoryLocationState | null) ?? null;
  const queryName = searchParams.get('name') || '';
  const categorySlug = (category || 'shows').toLowerCase();
  const categoryTitle =
    routeState?.category?.title || CATEGORY_TITLES[categorySlug] || 'Shows';

  const [items, setItems] = useState<ActorFilmographyItem[]>(
    routeState?.category?.items ?? []
  );
  const [loading, setLoading] = useState<boolean>(
    !(routeState?.category?.items && routeState.category.items.length > 0)
  );
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  useEffect(() => {
    const closeMenu = () => setOpenMenuId(null);
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-category-row-menu]')) return;
      closeMenu();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu();
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (routeState?.category?.items && routeState.category.items.length > 0) {
      setItems(routeState.category.items);
      setLoading(false);
      return;
    }

    const numericId = id && /^\d+$/.test(id) ? Number(id) : undefined;
    const controller = new AbortController();
    let mounted = true;
    setLoading(true);

    fetchStaffProfile(
      {
        staffId: numericId,
        name: routeState?.actorName || queryName,
      },
      controller.signal
    )
      .then((profile) => {
        if (!mounted) return;
        const cats = categorizeActorFilmography(profile?.works ?? []);
        const matched =
          cats.find((c) => c.slug === categorySlug) ?? cats[0] ?? null;
        setItems(matched?.items ?? []);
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
  }, [id, categorySlug, queryName, routeState?.actorName, routeState?.category]);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else if (id) {
      const suffix = queryName ? `?name=${encodeURIComponent(queryName)}` : '';
      navigate(`/person/${id}${suffix}`);
    } else {
      navigate('/');
    }
  };

  const handleCopyWorkLink = async (work: ActorFilmographyItem) => {
    const url = `${window.location.origin}/anime/${work.id}`;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
      }
      showToast(`Copied link to ${getAnimeTitle(work)}`);
    } catch {
      showToast(`Ready to share ${getAnimeTitle(work)}`);
    }
  };

  return (
    <div className="min-h-screen bg-black pb-24 text-white">
      {/* Top Header */}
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
          {categoryTitle}
        </h1>

        <div className="w-11 shrink-0" aria-hidden="true" />
      </header>

      {/* Vertical List (Image 2 1-to-1) */}
      <main className="mx-auto max-w-3xl px-5 pt-2 sm:px-8 sm:pt-4">
        {loading ? (
          <div className="space-y-4 py-2" aria-label={`Loading ${categoryTitle}`}>
            {Array.from({ length: 7 }, (_, idx) => (
              <div key={idx} className="flex items-center gap-4 py-2">
                <div className="aspect-[2/3] w-14 shrink-0 animate-pulse rounded-[10px] bg-[#1C1C1E] sm:w-16" />
                <div className="flex-1 space-y-2 border-b border-white/10 pb-5">
                  <div className="h-4 w-48 animate-pulse rounded bg-white/15" />
                  <div className="h-3.5 w-24 animate-pulse rounded bg-white/10" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-base font-semibold text-white/80">
              No titles found in {categoryTitle}.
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
          <ul className="space-y-0" aria-label={`${categoryTitle} filmography list`}>
            {items.map((work) => {
              const menuOpen = openMenuId === work.id;
              const inLibrary = isInLibrary(work.id);

              return (
                <li key={`${categorySlug}-${work.id}`} className="relative">
                  <div className="flex items-center gap-4 pt-2.5 sm:gap-5">
                    <Link
                      to={`/anime/${work.id}`}
                      aria-label={getAnimeTitle(work)}
                      className="pb-2.5 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                    >
                      <div className="relative aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-[10px] bg-[#1C1C1E] sm:w-16">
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
                    </Link>

                    <div className="flex min-w-0 flex-1 items-center justify-between gap-3 border-b border-white/15 pb-3.5">
                      <Link
                        to={`/anime/${work.id}`}
                        className="group min-w-0 flex-1 py-2 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                      >
                        <p className="truncate text-[16px] font-bold tracking-tight text-white transition-colors group-hover:text-[#0A84FF] sm:text-[17px]">
                          <AnimeTitleText anime={work} />
                        </p>
                        <p className="mt-0.5 truncate text-sm font-medium text-[#8E8E93] sm:text-[15px]">
                          {work.subtitle}
                        </p>
                      </Link>

                      <div data-category-row-menu className="relative shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setOpenMenuId(menuOpen ? null : work.id);
                          }}
                          aria-label={`${getAnimeTitle(work)} options`}
                          aria-expanded={menuOpen}
                          className="flex h-11 w-11 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                        >
                          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                        </button>

                        {menuOpen && (
                          <div className="liquid-glass-surface absolute right-0 top-11 z-40 w-48 overflow-hidden rounded-xl py-1 shadow-2xl">
                            <Link
                              to={`/anime/${work.id}`}
                              onClick={() => setOpenMenuId(null)}
                              className="block w-full px-3.5 py-2 text-left text-xs font-semibold text-white hover:bg-white/10"
                            >
                              Go to Details
                            </Link>
                            <button
                              type="button"
                              onClick={() => {
                                toggleLibrary(work.id, getAnimeTitle(work));
                                setOpenMenuId(null);
                              }}
                              className="w-full px-3.5 py-2 text-left text-xs font-semibold text-white hover:bg-white/10"
                            >
                              {inLibrary ? 'Remove from Library' : 'Add to Library'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                void handleCopyWorkLink(work);
                              }}
                              className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#0A84FF] hover:bg-white/10"
                            >
                              Copy Link
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
