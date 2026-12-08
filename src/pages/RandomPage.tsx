import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Dices, RefreshCw } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { pickRandomCatalogId } from '../utils/catalog';

export function RandomPage() {
  const navigate = useNavigate();
  const { trendingAnime, catalogMap, isLoadingTrending, reloadTrending } = useAppState();

  const pool = trendingAnime.length > 0 ? trendingAnime : Object.values(catalogMap);

  useEffect(() => {
    const id = pickRandomCatalogId(pool);
    if (id) {
      navigate(`/anime/${id}`, {
        replace: true,
        state: catalogMap[id] ? { anime: catalogMap[id] } : undefined,
      });
    }
  }, [pool, catalogMap, navigate]);

  if (!isLoadingTrending && pool.length === 0) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-6 text-center">
        <Dices className="h-10 w-10 text-[#0A84FF]" />
        <div className="space-y-1">
          <h1 className="text-lg font-bold tracking-tight">No anime catalog available</h1>
          <p className="text-sm text-gray-400">
            Could not load trending anime to pick a random title.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={reloadTrending}
            className="inline-flex items-center gap-2 rounded-full bg-[#0A84FF] px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Retry</span>
          </button>
          <Link
            to="/browse"
            className="liquid-glass rounded-full px-5 py-2.5 text-sm font-semibold"
          >
            Browse Catalog
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 text-center">
      <Dices className="h-10 w-10 animate-spin text-[#0A84FF]" />
      <p className="text-sm font-semibold text-gray-400">
        Picking a random anime for you…
      </p>
    </div>
  );
}
