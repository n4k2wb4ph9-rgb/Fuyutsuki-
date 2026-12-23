import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, Tv, Users, X } from 'lucide-react';
import type { AnimeEntry } from '../types/anime';
import { ArtworkDisplay } from './ArtworkDisplay';
import { AnimeTitleText } from './AnimeTitleText';

export type NotificationTab = 'All' | 'Episodes' | 'Social' | 'Updates';

const NOTIFICATION_TABS: readonly NotificationTab[] = [
  'All',
  'Episodes',
  'Social',
  'Updates',
] as const;

export interface NotificationItem {
  id: string;
  category: 'Episodes' | 'Social' | 'Updates';
  title: string;
  subtitle: string;
  timestamp: string;
  anime?: AnimeEntry;
  targetPath?: string;
}

interface NotificationsOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  items: NotificationItem[];
  readIds: string[];
  onMarkAllRead: () => void;
  onMarkOneRead: (id: string) => void;
}

function EmptyState({ tab }: { tab: NotificationTab }) {
  const copy: Record<NotificationTab, { title: string; subtitle: string; icon: typeof Bell }> = {
    Episodes: {
      title: 'No new episodes yet',
      subtitle: 'Follow a show to hear when its next episode is out.',
      icon: Tv,
    },
    Social: {
      title: 'Nothing from people yet',
      subtitle: 'Replies, likes, mentions and new followers show up here.',
      icon: Users,
    },
    Updates: {
      title: 'No updates yet',
      subtitle: 'Fuyutsuki announcements and release notes show up here.',
      icon: Bell,
    },
    All: {
      title: 'No notifications yet',
      subtitle: 'Follow a show or connect with people to see activity here.',
      icon: Bell,
    },
  };

  const { title, subtitle, icon: Icon } = copy[tab];

  return (
    <div className="flex flex-col items-center justify-center px-6 py-24 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.06] text-gray-400">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="text-base font-semibold tracking-tight text-white">{title}</p>
      <p className="mt-1.5 max-w-[260px] text-sm leading-relaxed text-gray-400">
        {subtitle}
      </p>
    </div>
  );
}

export function NotificationsOverlay({
  isOpen,
  onClose,
  items,
  readIds,
  onMarkAllRead,
  onMarkOneRead,
}: NotificationsOverlayProps) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<NotificationTab>('All');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  const filteredItems = useMemo(() => {
    if (activeTab === 'All') return items;
    return items.filter((item) => item.category === activeTab);
  }, [items, activeTab]);

  const hasUnread = useMemo(
    () => items.some((item) => !readSet.has(item.id)),
    [items, readSet]
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Notifications"
        >
          {/* Backdrop */}
          <motion.button
            type="button"
            aria-label="Close notifications"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
          />

          {/* Full-screen on mobile, clean dark sheet on desktop */}
          <motion.div
            initial={{ y: 36, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 36, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex h-full w-full flex-col bg-black text-white sm:h-[min(680px,86vh)] sm:max-w-lg sm:overflow-hidden sm:rounded-2xl sm:border sm:border-white/10 sm:bg-[#0A0A0A] sm:shadow-2xl"
          >
            {/* Header Row */}
            <header className="flex items-center justify-between gap-3 px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-3 sm:px-5 sm:pt-5">
              <h2 className="text-2xl font-bold tracking-tight text-white">
                Notifications
              </h2>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  disabled={!hasUnread && items.length === 0}
                  className="min-h-[44px] px-2 text-sm font-medium text-gray-400 transition-colors hover:text-white disabled:opacity-40 whitespace-nowrap"
                >
                  Mark all read
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close notifications"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 active:scale-95"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </header>

            {/* Tabs Row (solid white pill active state) */}
            <nav
              aria-label="Notification categories"
              className="scrollbar-hide flex items-center gap-1.5 overflow-x-auto border-b border-white/10 px-4 pb-3 sm:px-5"
            >
              {NOTIFICATION_TABS.map((tab) => {
                const isActive = activeTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={`relative min-h-[36px] shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                      isActive
                        ? 'text-black'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="notifications-tab-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-white"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{tab}</span>
                  </button>
                );
              })}
            </nav>

            {/* Body */}
            <div className="liquid-glass-scrollbar flex-1 overflow-y-auto pb-[max(env(safe-area-inset-bottom),1.5rem)]">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                >
                  {filteredItems.length === 0 ? (
                    <EmptyState tab={activeTab} />
                  ) : (
                    <ul className="divide-y divide-white/[0.06] px-2 pt-2 sm:px-3">
                      {filteredItems.map((item) => {
                        const isUnread = !readSet.has(item.id);
                        const RowIcon =
                          item.category === 'Episodes'
                            ? Tv
                            : item.category === 'Social'
                              ? Users
                              : Bell;

                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => {
                                onMarkOneRead(item.id);
                                onClose();
                                if (item.targetPath) {
                                  navigate(item.targetPath, {
                                    state: item.anime ? { anime: item.anime } : undefined,
                                  });
                                }
                              }}
                              className="flex min-h-[68px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/[0.06]"
                            >
                              {item.anime ? (
                                <div className="relative h-14 w-11 shrink-0 overflow-hidden rounded-md bg-[#0A0A0A]">
                                  <ArtworkDisplay
                                    imageUrl={item.anime.posterUrl}
                                    alt={item.title}
                                    anime={item.anime}
                                    artTheme={item.anime.artTheme}
                                    variant="poster"
                                    className="h-full w-full object-cover"
                                  />
                                </div>
                              ) : (
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white">
                                  <RowIcon className="h-4 w-4" aria-hidden="true" />
                                </div>
                              )}

                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold text-white">
                                  {item.anime ? (
                                    <AnimeTitleText anime={item.anime} />
                                  ) : (
                                    item.title
                                  )}
                                </p>
                                <p className="mt-0.5 truncate text-xs text-gray-400">
                                  {item.subtitle}
                                </p>
                              </div>

                              <div className="flex shrink-0 flex-col items-end gap-1.5">
                                <span className="text-[11px] text-gray-400 tabular-nums">
                                  {item.timestamp}
                                </span>
                                {isUnread && (
                                  <span
                                    aria-label="Unread"
                                    className="h-2 w-2 rounded-full bg-white"
                                  />
                                )}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
