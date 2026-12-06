import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Trash2, Play, Layers } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ArtworkDisplay } from '../components/ArtworkDisplay';

export function LibraryPage() {
  const { libraryIds, catalogMap, toggleLibrary, openPlayer } = useAppState();
  const savedEntries = libraryIds
    .map((id) => catalogMap[id])
    .filter(Boolean);

  return (
    <div className="min-h-screen bg-black pb-32 text-white">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 pt-6 pb-4 sm:px-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Library
          </h1>
          <p className="mt-1 text-sm text-gray-400">
            {savedEntries.length}{' '}
            {savedEntries.length === 1 ? 'title saved' : 'titles saved'} in your Up Next queue
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 sm:px-8">
        {savedEntries.length === 0 ? (
          <div className="liquid-glass-surface mt-6 flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
            <Layers className="h-10 w-10 text-gray-500" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold tracking-tight text-white">
              Your Library is Empty
            </h2>
            <p className="mt-1 max-w-sm text-sm text-gray-400">
              Tap the + button on any anime or film to save it here for quick playback.
            </p>
            <Link
              to="/"
              className="mt-6 rounded-full bg-white px-6 py-2.5 text-sm font-bold text-black transition-transform hover:scale-[1.02]"
            >
              Browse Home
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {savedEntries.map((item) => (
              <motion.div
                key={item.id}
                whileHover={{ scale: 1.03 }}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#2C2C2E] bg-[#1C1C1E]/60 p-2.5"
              >
                <Link
                  to={`/anime/${item.id}`}
                  state={{ anime: item }}
                  className="block"
                >
                  <div className="aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#1C1C1E]">
                    <ArtworkDisplay
                      imageUrl={item.posterUrl}
                      alt={item.title}
                      title={item.posterUrl ? undefined : item.title}
                      artTheme={item.artTheme}
                      variant="poster"
                    />
                  </div>
                  <p className="mt-2.5 truncate text-sm font-bold tracking-tight text-white">
                    {item.title}
                  </p>
                  <p className="text-xs text-gray-400">
                    {item.genre} · {item.rating}
                  </p>
                </Link>

                <div className="mt-3 flex items-center gap-2">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={() => openPlayer(item.id, 1, 1)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-white py-2 text-xs font-bold text-black"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Play</span>
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={() => toggleLibrary(item.id, item.title)}
                    aria-label={`Remove ${item.title} from Library`}
                    className="liquid-glass flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-300 hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </motion.button>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
