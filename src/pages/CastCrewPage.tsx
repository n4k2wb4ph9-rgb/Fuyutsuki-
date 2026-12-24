import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { fetchAnimeById } from '../api/anilist';
import { useAppState } from '../context/AppStateContext';
import type { CastMember } from '../types/anime';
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
          Cast &amp; crew
        </h1>

        <div className="h-10 w-10 shrink-0" aria-hidden="true" />
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-2 sm:px-8">
        {loading ? (
          <div className="divide-y divide-white/10" aria-label="Loading cast and crew">
            {Array.from({ length: 6 }, (_, idx) => (
              <div key={idx} className="flex items-center gap-3.5 py-3">
                <div
                  data-avatar-circle="true"
                  className="avatar-circle h-12 w-12 shrink-0 animate-pulse rounded-full border border-white/10 bg-[#0A0A0A]"
                />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-44 animate-pulse rounded bg-[#0A0A0A]" />
                  <div className="h-3 w-28 animate-pulse rounded bg-[#0A0A0A]" />
                </div>
              </div>
            ))}
          </div>
        ) : cast.length === 0 ? (
          <div className="my-12 rounded-xl border border-white/10 bg-[#0A0A0A] px-6 py-12 text-center">
            <p className="text-sm font-semibold text-white">
              No cast or crew credits listed yet.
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
          <ul className="divide-y divide-white/10" aria-label="Full cast and crew list">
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
                    className="group flex items-center gap-3.5 py-3 transition-colors hover:bg-white/[0.03]"
                  >
                    <PersonAvatar member={member} size="list" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-bold tracking-tight text-white group-hover:underline">
                        {member.name}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-gray-400">
                        {member.character || 'Character'}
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
