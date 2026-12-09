import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  EpisodesNoteIcon,
  LibraryMenuRow,
  LibrarySubHeader,
  PlaylistsMenuIcon,
  SeriesStackIcon,
  StudiosMicIcon,
} from '../components/library/LibraryPrimitives';

export function LibraryDownloadedPage() {
  const navigate = useNavigate();

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="min-h-screen bg-black pb-24 text-white"
    >
      {/* Centered 'Downloaded' header with Back button top-left (IMG_5648 1-to-1) */}
      <LibrarySubHeader
        title="Downloaded"
        centeredTitle="Downloaded"
        backFallback="/library"
      />

      {/* Clean 4-row sub-menu matching IMG_5648 1-to-1 */}
      <main className="mx-auto max-w-5xl px-4 pt-3 sm:px-8">
        <nav
          aria-label="Downloaded categories"
          className="divide-y divide-white/10 border-b border-white/10"
        >
          <LibraryMenuRow
            icon={<PlaylistsMenuIcon />}
            label="My Lists"
            onClick={() => navigate('/library/lists?downloaded=1')}
          />
          <LibraryMenuRow
            icon={<StudiosMicIcon />}
            label="Studios"
            onClick={() => navigate('/library/studios?downloaded=1')}
          />
          <LibraryMenuRow
            icon={<SeriesStackIcon />}
            label="Series"
            onClick={() => navigate('/library/series?downloaded=1')}
          />
          <LibraryMenuRow
            icon={<EpisodesNoteIcon />}
            label="Episodes"
            onClick={() => navigate('/library/episodes?downloaded=1')}
          />
        </nav>
      </main>
    </motion.div>
  );
}
