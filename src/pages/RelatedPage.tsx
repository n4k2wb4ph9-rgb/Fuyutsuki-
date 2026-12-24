import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { fetchAnimeById } from '../api/anilist';
import { useAppState } from '../context/AppStateContext';
import { createFallbackAnimeEntry, type RelatedAnimePreview } from '../types/anime';
import { ArtworkDisplay } from '../components/ArtworkDisplay';
import { AnimeTitleText } from '../components/AnimeTitleText';
import { AnimeCoverTrigger } from '../components/AnimeCoverTrigger';

interface RelatedLocationState {
  related?: RelatedAnimePreview[];
  title?: string;
  animeId?: string;
}

export function RelatedPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { getAnimeById, trendingAnime, registerEntries } = useAppState();

  const routeState = (location.state as RelatedLocationState | null) ?? null;
  const cachedAnime = getAnimeById(routeState?.animeId || id);

  const [items, setItems] = useState<RelatedAnimePreview[]>(
    routeState?.related && routeState.related.length > 0
      ? routeState.related
      : (cachedAnime.relatedItems ?? [])
  );
  const [loading, setLoading] = useState<boolean>(
    !(routeState?.related && routeState.related.length > 0) &&
      (cachedAnime.relatedItems ?? []).length === 0
  );

  useEffect(() => {
    if (routeState?.related && routeState.related.length > 0) {
      setItems(routeState.related);
      setLoading(false);
      return;
    }

    const targetId = routeState?.animeId || id;
    const numericId = Number(targetId);
    if (!targetId || !Number.isInteger(numericId) || numericId <= 0) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let mounted = true;
    setLoading(items.length === 0);

    fetchAnimeById(numericId, controller.signal)
      .then((entry) => {
        if (!mounted) return;
        registerEntries([entry]);
        const primary = entry.relatedItems ?? [];
        if (primary.length > 0) {
          setItems(primary);
        } else {
          const fallback = trendingAnime
            .filter((t) => t.id !== entry.id)
            .slice(0, 12)
            .map((t) => ({
              id: t.id,
              title: t.title,
              englishTitle: t.englishTitle,
              romajiTitle: t.romajiTitle,
              nativeTitle: t.nativeTitle,
              posterUrl: t.posterUrl,
              artTheme: t.artTheme,
              genre: t.genre,
            }));
          setItems(fallback);
        }
        setLoading(false);
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, routeState?.animeId, routeState?.related]);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else if (id) {
      navigate(`/anime/${id}`);
    } else {
      navigate('/');
    }
  };

  return (
    <div className="min-h-screen bg-black pb-20 text-white">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/10 bg-black/95 px-4 backdrop-blur-md sm:px-8">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Go back"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:border-white/35 hover:bg-white/10"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <h1 className="truncate px-3 text-center text-base font-bold tracking-tight text-white">
          Related
        </h1>

        <div className="h-10 w-10 shrink-0" aria-hidden="true" />
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-2 sm:px-8">
        {loading ? (
          <div className="divide-y divide-white/10" aria-label="Loading related titles">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="flex items-center gap-3.5 py-3">
                <div className="aspect-[2/3] w-14 shrink-0 animate-pulse rounded-lg border border-white/10 bg-[#0A0A0A]" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-1/2 animate-pulse rounded bg-[#0A0A0A]" />
                  <div className="h-3 w-1/3 animate-pulse rounded bg-[#0A0A0A]" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="my-12 rounded-xl border border-white/10 bg-[#0A0A0A] px-6 py-12 text-center">
            <p className="text-sm font-semibold text-white">
              No related titles found.
            </p>
            <button
              type="button"
              onClick={handleBack}
              className="mt-4 rounded-lg border border-white/15 bg-[#111111] px-5 py-2 text-xs font-bold tracking-wider text-white uppercase transition-colors hover:bg-white hover:text-black"
            >
              Back to Title
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-white/10" aria-label="Related anime list">
            {items.map((rel) => {
              const altTitle =
                rel.romajiTitle && rel.romajiTitle !== rel.title
                  ? rel.romajiTitle
                  : rel.nativeTitle && rel.nativeTitle !== rel.title
                    ? rel.nativeTitle
                    : undefined;

              const relAnime = {
                ...createFallbackAnimeEntry(rel.id),
                ...getAnimeById(rel.id),
                id: rel.id,
                title: rel.title,
                englishTitle: rel.englishTitle,
                romajiTitle: rel.romajiTitle,
                nativeTitle: rel.nativeTitle,
                posterUrl: rel.posterUrl,
                artTheme: rel.artTheme || cachedAnime.artTheme,
                genre: rel.genre || 'Anime',
              };

              return (
                <li key={rel.id}>
                  <AnimeCoverTrigger
                    anime={relAnime}
                    onActivate={() => navigate(`/anime/${rel.id}`)}
                    ariaLabel={rel.title}
                    className="group flex items-center gap-3.5 py-3 transition-colors hover:bg-white/[0.03]"
                  >
                    <div className="relative aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#0A0A0A]">
                      <ArtworkDisplay
                        imageUrl={rel.posterUrl}
                        alt={rel.title}
                        title={rel.posterUrl ? undefined : rel.title}
                        anime={rel}
                        artTheme={rel.artTheme || cachedAnime.artTheme}
                        variant="poster"
                        className="h-full w-full object-cover"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-bold tracking-tight text-white group-hover:underline">
                        <AnimeTitleText anime={rel} />
                      </p>
                      {altTitle && (
                        <p className="mt-0.5 truncate text-xs text-gray-400">
                          {altTitle}
                        </p>
                      )}
                    </div>
                  </AnimeCoverTrigger>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
