import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { fetchAnimeById } from '../api/anilist';
import { useAppState } from '../context/AppStateContext';
import type { CastMember } from '../data/mockData';
import { PersonAvatar } from '../components/PersonAvatar';
import { buildPersonProfilePath } from '../utils/castFilmography';

interface CastCrewLocationState {
  cast?: CastMember[];
  title?: string;
  animeId?: string;
}

export function CastCrewPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { getAnimeById, registerEntries } = useAppState();

  const routeState = (location.state as CastCrewLocationState | null) ?? null;
  const cachedAnime = getAnimeById(routeState?.animeId || id);

  const [cast, setCast] = useState<CastMember[]>(
    routeState?.cast && routeState.cast.length > 0
      ? routeState.cast
      : (cachedAnime.cast ?? [])
  );
  const [seriesTitle, setSeriesTitle] = useState<string>(
    routeState?.title || (cachedAnime.title !== 'Loading Title...' ? cachedAnime.title : '')
  );
  const [loading, setLoading] = useState<boolean>(
    !(routeState?.cast && routeState.cast.length > 0) && (cachedAnime.cast ?? []).length === 0
  );

  useEffect(() => {
    const targetId = routeState?.animeId || id;
    if (!targetId) {
      setLoading(false);
      return;
    }

    if (routeState?.cast && routeState.cast.length > 0) {
      setCast(routeState.cast);
      if (routeState.title) setSeriesTitle(routeState.title);
      setLoading(false);
      return;
    }

    const numericId = Number(targetId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let mounted = true;
    setLoading(cast.length === 0);

    fetchAnimeById(numericId, controller.signal)
      .then((entry) => {
        if (!mounted) return;
        registerEntries([entry]);
        setCast(entry.cast ?? []);
        setSeriesTitle(entry.title);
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
  }, [id, routeState?.animeId, routeState?.cast, routeState?.title, registerEntries]);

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
      {/* Sticky Apple TV Header */}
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
          Cast &amp; Crew
        </h1>

        <div className="w-11 shrink-0" aria-hidden="true" />
      </header>

      <main className="mx-auto max-w-3xl px-5 pt-2 sm:px-8 sm:pt-4">
        {loading ? (
          <div className="space-y-4 py-2" aria-label="Loading cast and crew">
            {Array.from({ length: 6 }, (_, idx) => (
              <div key={idx} className="flex items-center gap-4 py-2">
                <div className="h-16 w-16 shrink-0 animate-pulse rounded-full bg-white/10 sm:h-[72px] sm:w-[72px]" />
                <div className="flex-1 space-y-2 border-b border-white/10 pb-4">
                  <div className="h-4 w-44 animate-pulse rounded bg-white/15" />
                  <div className="h-3.5 w-28 animate-pulse rounded bg-white/10" />
                </div>
              </div>
            ))}
          </div>
        ) : cast.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-base font-semibold text-white/80">
              No cast or crew credits listed yet.
            </p>
            <button
              type="button"
              onClick={handleBack}
              className="mt-4 rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
            >
              Back to Title
            </button>
          </div>
        ) : (
          <ul className="space-y-0" aria-label="Full cast and crew list">
            {cast.map((member) => {
              const personPath = buildPersonProfilePath(member);
              return (
                <li key={member.id}>
                  <Link
                    to={personPath}
                    state={{
                      member,
                      fromAnimeId: routeState?.animeId || id,
                      fromTitle: seriesTitle,
                    }}
                    className="group flex items-center gap-4 pt-3 transition-colors hover:bg-white/[0.03] sm:gap-5 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                  >
                    <div className="pb-3">
                      <PersonAvatar member={member} size="list" />
                    </div>
                    <div className="min-w-0 flex-1 border-b border-white/15 pb-4">
                      <p className="truncate text-[16px] font-bold tracking-tight text-white transition-colors group-hover:text-[#0A84FF] sm:text-[17px]">
                        {member.name}
                      </p>
                      <p className="mt-0.5 truncate text-sm font-medium text-[#8E8E93] sm:text-[15px]">
                        {member.character}
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
