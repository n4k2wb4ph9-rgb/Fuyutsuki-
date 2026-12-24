import React from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from 'react-router-dom';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { AppSidebar } from './components/AppSidebar';
import { ProfileSheet } from './components/ProfileSheet';
import { AuthModal } from './components/AuthModal';
import { SettingsModal } from './components/SettingsModal';
import { QuickSearchModal } from './components/QuickSearchModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProtectedRoute } from './components/ProtectedRoute';
import { CollectibleCard } from './components/CollectibleCard';
import { lazyWithRetry } from './utils/moduleLoadRecovery';

const LiquidGlassVideoPlayer = lazyWithRetry(() =>
  import('./components/LiquidGlassVideoPlayer').then((module) => ({
    default: module.LiquidGlassVideoPlayer,
  }))
);
const HomePage = lazyWithRetry(() =>
  import('./pages/HomePage').then((page) => ({ default: page.HomePage }))
);
const DetailPage = lazyWithRetry(() =>
  import('./pages/DetailPage').then((page) => ({ default: page.DetailPage }))
);
const DiscoverPage = lazyWithRetry(() =>
  import('./pages/DiscoverPage').then((page) => ({ default: page.DiscoverPage }))
);
const BrowsePage = lazyWithRetry(() =>
  import('./pages/BrowsePage').then((page) => ({ default: page.BrowsePage }))
);
const GenrePage = lazyWithRetry(() =>
  import('./pages/GenrePage').then((page) => ({ default: page.GenrePage }))
);
const SchedulePage = lazyWithRetry(() =>
  import('./pages/SchedulePage').then((page) => ({ default: page.SchedulePage }))
);
const MyLibraryPage = lazyWithRetry(() =>
  import('./pages/MyLibraryPage').then((page) => ({ default: page.MyLibraryPage }))
);
const LibraryListsPage = lazyWithRetry(() =>
  import('./pages/LibraryListsPage').then((page) => ({ default: page.LibraryListsPage }))
);
const LibraryStudiosPage = lazyWithRetry(() =>
  import('./pages/LibraryStudiosPage').then((page) => ({ default: page.LibraryStudiosPage }))
);
const LibrarySeriesPage = lazyWithRetry(() =>
  import('./pages/LibrarySeriesPage').then((page) => ({ default: page.LibrarySeriesPage }))
);
const LibraryEpisodesPage = lazyWithRetry(() =>
  import('./pages/LibraryEpisodesPage').then((page) => ({ default: page.LibraryEpisodesPage }))
);
const LibraryDownloadedPage = lazyWithRetry(() =>
  import('./pages/LibraryDownloadedPage').then((page) => ({ default: page.LibraryDownloadedPage }))
);
const WatchPage = lazyWithRetry(() =>
  import('./pages/WatchPage').then((page) => ({ default: page.WatchPage }))
);
const RandomPage = lazyWithRetry(() =>
  import('./pages/RandomPage').then((page) => ({ default: page.RandomPage }))
);
const AppleTvPage = lazyWithRetry(() =>
  import('./pages/AppleTvPage').then((page) => ({ default: page.AppleTvPage }))
);
const MoviesPage = lazyWithRetry(() =>
  import('./pages/MoviesPage').then((page) => ({ default: page.MoviesPage }))
);
const CategoryListPage = lazyWithRetry(() =>
  import('./pages/CategoryListPage').then((page) => ({ default: page.CategoryListPage }))
);
const SearchPage = lazyWithRetry(() =>
  import('./pages/SearchPage').then((page) => ({ default: page.SearchPage }))
);
const CastCrewPage = lazyWithRetry(() =>
  import('./pages/CastCrewPage').then((page) => ({ default: page.CastCrewPage }))
);
const TrailersPage = lazyWithRetry(() =>
  import('./pages/TrailersPage').then((page) => ({ default: page.TrailersPage }))
);
const RelatedPage = lazyWithRetry(() =>
  import('./pages/RelatedPage').then((page) => ({ default: page.RelatedPage }))
);
const ReviewsPage = lazyWithRetry(() =>
  import('./pages/ReviewsPage').then((page) => ({ default: page.ReviewsPage }))
);
const PersonProfilePage = lazyWithRetry(() =>
  import('./pages/PersonProfilePage').then((page) => ({ default: page.PersonProfilePage }))
);
const PersonCategoryPage = lazyWithRetry(() =>
  import('./pages/PersonCategoryPage').then((page) => ({ default: page.PersonCategoryPage }))
);
const Profile = lazyWithRetry(() =>
  import('./pages/Profile').then((page) => ({ default: page.Profile }))
);
const CommunityProfilePage = lazyWithRetry(() =>
  import('./pages/CommunityProfilePage').then((page) => ({ default: page.CommunityProfilePage }))
);
const ProfileStatsPage = lazyWithRetry(() =>
  import('./pages/ProfileStatsPage').then((page) => ({ default: page.ProfileStatsPage }))
);
const ProfileBioPage = lazyWithRetry(() =>
  import('./pages/ProfileBioPage').then((page) => ({ default: page.ProfileBioPage }))
);
const TopAnimePage = lazyWithRetry(() =>
  import('./pages/TopAnimePage').then((page) => ({ default: page.TopAnimePage }))
);
const PlaylistDetailPage = lazyWithRetry(() =>
  import('./pages/PlaylistDetailPage').then((page) => ({ default: page.PlaylistDetailPage }))
);
const ContinueWatchingPage = lazyWithRetry(() =>
  import('./pages/ContinueWatchingPage').then((page) => ({ default: page.ContinueWatchingPage }))
);
const SettingsPage = lazyWithRetry(() =>
  import('./pages/SettingsPage').then((page) => ({ default: page.SettingsPage }))
);

function ToastBanner() {
  const { toastMessage } = useAppState();

  return (
    <AnimatePresence>
      {toastMessage && (
        <motion.div
          initial={{ opacity: 0, y: -12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.96 }}
          transition={{ duration: 0.18 }}
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-5 z-[80] flex justify-center px-4"
        >
          <div className="rounded-xl border border-white/15 bg-[#0A0A0A]/95 px-5 py-2.5 text-xs font-bold tracking-tight text-white shadow-2xl backdrop-blur-md">
            {toastMessage}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.985, y: 14 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.985, y: -10 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
    >
      <React.Suspense
        fallback={
          <div role="status" className="min-h-[50vh] px-6 py-16 text-center text-sm text-white/65">
            Loading…
          </div>
        }
      >
        {children}
      </React.Suspense>
    </motion.div>
  );
}

function AnimatedRoutes() {
  const location = useLocation();

  React.useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [location.pathname]);

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route
          path="/"
          element={
            <PageTransition>
              <HomePage />
            </PageTransition>
          }
        />
        <Route
          path="/discover"
          element={
            <PageTransition>
              <DiscoverPage />
            </PageTransition>
          }
        />
        <Route
          path="/browse"
          element={
            <PageTransition>
              <BrowsePage />
            </PageTransition>
          }
        />
        <Route
          path="/genre/:genreName"
          element={
            <PageTransition>
              <GenrePage />
            </PageTransition>
          }
        />
        <Route
          path="/browse/genre/:genreName"
          element={
            <PageTransition>
              <GenrePage />
            </PageTransition>
          }
        />
        <Route
          path="/random"
          element={
            <PageTransition>
              <RandomPage />
            </PageTransition>
          }
        />
        <Route
          path="/schedule"
          element={
            <PageTransition>
              <SchedulePage />
            </PageTransition>
          }
        />

        <Route
          path="/my"
          element={
            <ProtectedRoute sectionName="saved library">
              <PageTransition>
                <MyLibraryPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path="/library"
          element={
            <ProtectedRoute sectionName="saved library">
              <PageTransition>
                <MyLibraryPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path="/library/lists"
          element={
            <ProtectedRoute sectionName="library lists">
              <PageTransition>
                <LibraryListsPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path="/library/playlists"
          element={<Navigate to="/library/lists" replace />}
        />
        <Route
          path="/library/studios"
          element={
            <ProtectedRoute sectionName="library studios">
              <PageTransition>
                <LibraryStudiosPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path="/library/artists"
          element={<Navigate to="/library/studios" replace />}
        />
        <Route
          path="/library/series"
          element={
            <ProtectedRoute sectionName="library series">
              <PageTransition>
                <LibrarySeriesPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path="/library/albums"
          element={<Navigate to="/library/series" replace />}
        />
        <Route
          path="/library/episodes"
          element={
            <ProtectedRoute sectionName="library episodes">
              <PageTransition>
                <LibraryEpisodesPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path="/library/songs"
          element={<Navigate to="/library/episodes" replace />}
        />
        <Route
          path="/library/downloaded"
          element={
            <ProtectedRoute sectionName="downloaded anime">
              <PageTransition>
                <LibraryDownloadedPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path="/u/:username"
          element={
            <PageTransition>
              <CommunityProfilePage />
            </PageTransition>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute sectionName="profile">
              <PageTransition>
                <Profile />
              </PageTransition>
            </ProtectedRoute>
          }
        />

        <Route
          path="/profile/stats"
          element={
            <ProtectedRoute sectionName="watch statistics">
              <PageTransition>
                <ProfileStatsPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile/bio"
          element={
            <ProtectedRoute sectionName="profile bio">
              <PageTransition>
                <ProfileBioPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile/top-anime"
          element={
            <ProtectedRoute sectionName="top anime">
              <PageTransition>
                <TopAnimePage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile/playlist/:id"
          element={
            <ProtectedRoute sectionName="playlist">
              <PageTransition>
                <PlaylistDetailPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path="/continue-watching"
          element={
            <PageTransition>
              <ContinueWatchingPage />
            </PageTransition>
          }
        />
        <Route
          path="/settings"
          element={
            <PageTransition>
              <SettingsPage />
            </PageTransition>
          }
        />
        <Route
          path="/watch/:id"
          element={
            <PageTransition>
              <WatchPage />
            </PageTransition>
          }
        />
        <Route
          path="/anime/:id"
          element={
            <PageTransition>
              <DetailPage />
            </PageTransition>
          }
        />
        <Route
          path="/anime/:id/cast"
          element={
            <PageTransition>
              <CastCrewPage />
            </PageTransition>
          }
        />
        <Route
          path="/anime/:id/trailers"
          element={
            <PageTransition>
              <TrailersPage />
            </PageTransition>
          }
        />
        <Route
          path="/anime/:id/related"
          element={
            <PageTransition>
              <RelatedPage />
            </PageTransition>
          }
        />
        <Route
          path="/anime/:id/reviews"
          element={
            <PageTransition>
              <ReviewsPage />
            </PageTransition>
          }
        />
        <Route
          path="/cast/:id"
          element={
            <PageTransition>
              <CastCrewPage />
            </PageTransition>
          }
        />
        <Route
          path="/person/:id"
          element={
            <PageTransition>
              <PersonProfilePage />
            </PageTransition>
          }
        />
        <Route
          path="/person/:id/category/:category"
          element={
            <PageTransition>
              <PersonCategoryPage />
            </PageTransition>
          }
        />
        <Route
          path="/title/:id"
          element={
            <PageTransition>
              <DetailPage />
            </PageTransition>
          }
        />
        <Route
          path="/tv"
          element={
            <PageTransition>
              <AppleTvPage />
            </PageTransition>
          }
        />
        <Route
          path="/movies"
          element={
            <PageTransition>
              <MoviesPage />
            </PageTransition>
          }
        />
        <Route
          path="/category"
          element={
            <PageTransition>
              <CategoryListPage />
            </PageTransition>
          }
        />
        <Route
          path="/search"
          element={
            <PageTransition>
              <SearchPage />
            </PageTransition>
          }
        />
        <Route path="/apple-tv" element={<Navigate to="/tv" replace />} />
        <Route path="/store" element={<Navigate to="/movies" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AnimatePresence>
  );
}

function AppShell() {
  const { activePlayer } = useAppState();
  return (
    <div className="app-shell-root min-h-screen bg-black text-white">
      <AppSidebar />
      <div
        aria-hidden={Boolean(activePlayer)}
        className={activePlayer ? 'invisible pointer-events-none select-none' : undefined}
      >
        <AnimatedRoutes />
      </div>
      {activePlayer && (
        <React.Suspense
          fallback={
            <div role="status" className="fixed inset-0 z-50 grid place-items-center bg-black text-sm text-white/70">
              Loading player…
            </div>
          }
        >
          <LiquidGlassVideoPlayer />
        </React.Suspense>
      )}
      <ProfileSheet />
      <AuthModal />
      <SettingsModal />
      <QuickSearchModal />
      <CollectibleCard />
      <OfflineIndicator />
      <ToastBanner />
    </div>
  );
}

function MotionRoot({ children }: { children: React.ReactNode }) {
  const { settings } = useAppState();
  return (
    <MotionConfig reducedMotion={settings.reduceMotion ? 'always' : 'user'}>
      {children}
    </MotionConfig>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppStateProvider>
        <MotionRoot>
          <AppShell />
        </MotionRoot>
      </AppStateProvider>
    </BrowserRouter>
  );
}
