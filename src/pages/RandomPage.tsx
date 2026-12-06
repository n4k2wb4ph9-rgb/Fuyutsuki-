import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dices } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { pickRandomCatalogId } from '../utils/catalog';

export function RandomPage() {
  const navigate = useNavigate();
  const { trendingAnime, catalogMap } = useAppState();

  useEffect(() => {
    const pool =
      trendingAnime.length > 0 ? trendingAnime : Object.values(catalogMap);
    const id = pickRandomCatalogId(pool);
    if (id) {
      navigate(`/anime/${id}`, {
        replace: true,
        state: catalogMap[id] ? { anime: catalogMap[id] } : undefined,
      });
    }
  }, [trendingAnime, catalogMap, navigate]);

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 text-center">
      <Dices className="h-10 w-10 animate-spin text-[#0A84FF]" />
      <p className="text-sm font-semibold text-gray-300">
        Picking a random anime for you…
      </p>
    </div>
  );
}
