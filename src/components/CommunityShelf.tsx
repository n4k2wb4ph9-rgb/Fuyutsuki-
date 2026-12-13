import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { RefreshCw } from 'lucide-react';
import { ArtworkDisplay } from './ArtworkDisplay';
import { getInitials } from '../utils/libraryData';
import { fetchActiveAniListUsers, rotateCommunityUsers } from '../utils/communityAccounts';
import type { SimilarTasteItem } from '../utils/profileData';

export function CommunityShelf() {
  const reduceMotion = useReducedMotion();
  const [communityUsers, setCommunityUsers] = useState<SimilarTasteItem[]>([]);
  const [communityOffset, setCommunityOffset] = useState(0);
  const communityListRef = useRef<HTMLDivElement>(null);
  const [communityPaused, setCommunityPaused] = useState(false);
  const [communityLoading, setCommunityLoading] = useState(true);
  const [communityRetry, setCommunityRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setCommunityLoading(true);
    fetchActiveAniListUsers(32, controller.signal).then((users) => {
      if (controller.signal.aborted) return;
      setCommunityUsers(users);
      setCommunityOffset(0);
      setCommunityLoading(false);
    });
    return () => controller.abort();
  }, [communityRetry]);

  useEffect(() => {
    communityListRef.current?.scrollTo({ left: 0, behavior: 'instant' });
  }, [communityOffset]);

  useEffect(() => {
    if (reduceMotion || communityPaused || communityUsers.length <= 8) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setCommunityOffset((offset) => (offset + 8) % communityUsers.length);
    }, 20000);
    return () => window.clearInterval(timer);
  }, [communityUsers.length, communityPaused, reduceMotion]);
  const similarTastes = useMemo(
    () => rotateCommunityUsers(communityUsers, communityOffset, 8),
    [communityUsers, communityOffset]
  );
  return (
    <section aria-labelledby="profile-similar-heading">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="profile-similar-heading" className="text-2xl font-extrabold tracking-tight text-white">
              AniList Community
            </h2>
            {communityUsers.length > 8 && (
              <button
                type="button"
                onClick={() => setCommunityOffset((offset) => (offset + 8) % communityUsers.length)}
                className="flex h-10 w-10 items-center justify-center rounded-full text-white/80 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#0A84FF]"
                aria-label="Show more AniList profiles"
              >
                <RefreshCw className="h-5 w-5" />
              </button>
            )}
          </div>
          <p className="mb-3 text-xs text-white/60">Recently active AniList members</p>
          {communityLoading ? (
            <p className="py-4 text-sm text-white/65" role="status">Loading community profiles…</p>
          ) : similarTastes.length === 0 ? (
            <div className="py-4 text-sm text-white/70">
              <p>Community profiles are unavailable right now.</p>
              <button type="button" onClick={() => setCommunityRetry((value) => value + 1)} className="mt-2 underline">Try again</button>
            </div>
          ) : (
            <div
              ref={communityListRef}
              className="scrollbar-hide -mx-4 flex gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0"
              onMouseEnter={() => setCommunityPaused(true)}
              onMouseLeave={() => setCommunityPaused(false)}
              onFocus={() => setCommunityPaused(true)}
              onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setCommunityPaused(false); }}
              onTouchStart={() => setCommunityPaused(true)}
              onTouchEnd={() => setCommunityPaused(false)}
              onTouchCancel={() => setCommunityPaused(false)}
            >
              {similarTastes.map((item) => (
                <motion.div key={item.id} whileTap={{ scale: 0.96 }} className="w-[116px] shrink-0 text-center sm:w-[132px]">
                  <Link to={item.profileUrl!} className="group block" aria-label={`View ${item.name}'s AniList profile`}>
                    <div className="mx-auto flex h-28 w-28 items-center justify-center overflow-hidden rounded-full bg-white/10 text-2xl font-bold text-white shadow-lg ring-1 ring-white/15 sm:h-32 sm:w-32">
                      {item.avatarUrl ? (
                        <ArtworkDisplay imageUrl={item.avatarUrl} alt={item.name} variant="poster" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                      ) : getInitials(item.name)}
                    </div>
                    <p className="mt-2 truncate text-xs font-bold text-white">{item.name}</p>
                    <p className="truncate text-[11px] text-white/60">{item.subtitle}</p>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}
        </section>
  );
}
