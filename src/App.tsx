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
import { LiquidGlassVideoPlayer } from './components/LiquidGlassVideoPlayer';
import { ProfileSheet } from './components/ProfileSheet';
import { AuthModal } from './components/AuthModal';
import { SettingsModal } from './components/SettingsModal';
import { QuickSearchModal } from './components/QuickSearchModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { HomePage } from './pages/HomePage';
import { DetailPage } from './pages/DetailPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { BrowsePage } from './pages/BrowsePage';
import { GenrePage } from './pages/GenrePage';
import { SchedulePage } from './pages/SchedulePage';
import { MyLibraryPage } from './pages/MyLibraryPage';
import { LibraryListsPage } from './pages/LibraryListsPage';
import { LibraryStudiosPage } from './pages/LibraryStudiosPage';
import { LibrarySeriesPage } from './pages/LibrarySeriesPage';
import { LibraryEpisodesPage } from './pages/LibraryEpisodesPage';
import { LibraryDownloadedPage } from './pages/LibraryDownloadedPage';
import { WatchPage } from './pages/WatchPage';
import { RandomPage } from './pages/RandomPage';
import { AppleTvPage } from './pages/AppleTvPage';
import { MoviesPage } from './pages/MoviesPage';
import { CategoryListPage } from './pages/CategoryListPage';
import { SearchPage } from './pages/SearchPage';
import { CastCrewPage } from './pages/CastCrewPage';
import { PersonProfilePage } from './pages/PersonProfilePage';
import { PersonCategoryPage } from './pages/PersonCategoryPage';
import { Profile } from './pages/Profile';
import { ProfileStatsPage } from './pages/ProfileStatsPage';
import { ProfileBioPage } from './pages/ProfileBioPage';
import { TopAnimePage } from './pages/TopAnimePage';
import { PlaylistDetailPage } from './pages/PlaylistDetailPage';
import { ContinueWatchingPage } from './pages/ContinueWatchingPage';
import { SettingsPage } from './pages/SettingsPage';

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
          <div className="liquid-glass-surface rounded-full px-5 py-2.5 text-xs font-semibold tracking-tight shadow-2xl">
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
      {children}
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
            <PageTransition>
              <MyLibraryPage />
            </PageTransition>
          }
        />
        <Route
          path="/library"
          element={
            <PageTransition>
              <MyLibraryPage />
            </PageTransition>
          }
        />
        <Route
          path="/library/lists"
          element={
            <PageTransition>
              <LibraryListsPage />
            </PageTransition>
          }
        />
        <Route
          path="/library/playlists"
          element={<Navigate to="/library/lists" replace />}
        />
        <Route
          path="/library/studios"
          element={
            <PageTransition>
              <LibraryStudiosPage />
            </PageTransition>
          }
        />
        <Route
          path="/library/artists"
          element={<Navigate to="/library/studios" replace />}
        />
        <Route
          path="/library/series"
          element={
            <PageTransition>
              <LibrarySeriesPage />
            </PageTransition>
          }
        />
        <Route
          path="/library/albums"
          element={<Navigate to="/library/series" replace />}
        />
        <Route
          path="/library/episodes"
          element={
            <PageTransition>
              <LibraryEpisodesPage />
            </PageTransition>
          }
        />
        <Route
          path="/library/songs"
          element={<Navigate to="/library/episodes" replace />}
        />
        <Route
          path="/library/downloaded"
          element={
            <PageTransition>
              <LibraryDownloadedPage />
            </PageTransition>
          }
        />
        <Route
          path="/profile"
          element={
            <PageTransition>
              <Profile />
            </PageTransition>
          }
        />
        <Route
          path="/profile/stats"
          element={
            <PageTransition>
              <ProfileStatsPage />
            </PageTransition>
          }
        />
        <Route
          path="/profile/bio"
          element={
            <PageTransition>
              <ProfileBioPage />
            </PageTransition>
          }
        />
        <Route
          path="/profile/top-anime"
          element={
            <PageTransition>
              <TopAnimePage />
            </PageTransition>
          }
        />
        <Route
          path="/profile/playlist/:id"
          element={
            <PageTransition>
              <PlaylistDetailPage />
            </PageTransition>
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
  return (
    <div className="app-shell-root min-h-screen bg-black text-white">
      <AppSidebar />
      <div>
        <AnimatedRoutes />
      </div>
      <LiquidGlassVideoPlayer />
      <ProfileSheet />
      <AuthModal />
      <SettingsModal />
      <QuickSearchModal />
      <OfflineIndicator />
      <ToastBanner />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AppStateProvider>
          <AppShell />
        </AppStateProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}
