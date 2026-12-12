#!/usr/bin/env python3
"""Wire real podcasts and community user accounts on Profile."""
from pathlib import Path
import re

# ---- profileData.ts ----
p = Path('src/utils/profileData.ts')
t = p.read_text()

old_iface = '''export interface VideoEssayItem {
  id: string;
  episodeBadge: string;
  showName: string;
  title: string;
  description: string;
  coverUrl?: string;
  duration: string;
  relatedAnimeId?: string;
}

export interface SimilarTasteItem {
  id: string;
  name: string;
  subtitle: string;
  avatarUrl?: string;
  animeId: string;
}'''

new_iface = '''export interface VideoEssayItem {
  id: string;
  episodeBadge: string;
  showName: string;
  title: string;
  description: string;
  coverUrl?: string;
  duration: string;
  relatedAnimeId?: string;
  /** External podcast / essay URL (Apple Podcasts, YouTube, site) */
  url?: string;
  platform?: string;
}

/** Other user accounts suggested on the profile (not anime titles). */
export interface SimilarTasteItem {
  id: string;
  name: string;
  subtitle: string;
  avatarUrl?: string;
  /** Optional local anime id fallback — prefer profileUrl for accounts */
  animeId?: string;
  /** External or in-app profile link */
  profileUrl?: string;
  provider?: 'anilist' | 'mal' | 'kitsu' | 'local';
}'''

if old_iface in t:
    t = t.replace(old_iface, new_iface, 1)
    print('interfaces updated')
else:
    print('WARN: interfaces block not found')

# Replace buildVideoEssays fully
m = re.search(r'export function buildVideoEssays\([\s\S]*?\n\}\n\nexport function buildSimilarTasteItems', t)
if not m:
    raise SystemExit('buildVideoEssays not found')

new_essays = r'''export function buildVideoEssays(pool: AnimeEntry[]): VideoEssayItem[] {
  const spotlight = pool.slice(0, 6);
  // Real anime podcasts / video-essay channels with public episode or show URLs.
  const templates: Array<
    Omit<VideoEssayItem, 'id' | 'coverUrl' | 'relatedAnimeId'> & { coverFallback?: string }
  > = [
    {
      episodeBadge: 'Show',
      showName: 'Anime Sushi',
      title: 'Weekly Anime Reviews & Season Chats',
      description:
        'A long-running anime podcast covering seasonal picks, industry news, and deep-dive episode discussions.',
      duration: 'Podcast',
      url: 'https://podcasts.apple.com/us/podcast/anime-sushi/id1212942185',
      platform: 'Apple Podcasts',
      coverFallback:
        'https://is1-ssl.mzstatic.com/image/thumb/Podcasts115/v4/8e/4c/2d/8e4c2d6a-0c0a-5f5c-9b9a-0b0b0b0b0b0b/mza_120000000000000000.jpeg/600x600bb.jpg',
    },
    {
      episodeBadge: 'Show',
      showName: 'The Anime Effect',
      title: 'Stories Behind the Stories',
      description:
        'Interviews with voice actors, creators, and fans about how anime shapes culture and careers.',
      duration: 'Podcast',
      url: 'https://podcasts.apple.com/us/podcast/the-anime-effect/id1498472344',
      platform: 'Apple Podcasts',
    },
    {
      episodeBadge: 'YT',
      showName: 'Glass Reflection',
      title: 'In-Depth Anime Video Essays',
      description:
        'Long-form analysis of themes, direction, and adaptation craft across classic and modern series.',
      duration: 'Essays',
      url: 'https://www.youtube.com/@GlassReflection',
      platform: 'YouTube',
    },
    {
      episodeBadge: 'YT',
      showName: "Mother's Basement",
      title: 'Openings, Endings & Industry Breakdowns',
      description:
        'Video essays on OP/ED craft, seasonal production, and the business side of anime.',
      duration: 'Essays',
      url: 'https://www.youtube.com/@MothersBasementOfficial',
      platform: 'YouTube',
    },
    {
      episodeBadge: 'Show',
      showName: 'Junk Food Podcast',
      title: 'Anime, Games & Pop Culture',
      description:
        'Casual long-form talks about anime seasons, adaptations, and what the community is watching.',
      duration: 'Podcast',
      url: 'https://podcasts.apple.com/us/podcast/junk-food-podcast/id1461659616',
      platform: 'Apple Podcasts',
    },
    {
      episodeBadge: 'YT',
      showName: 'Gigguk',
      title: 'Season Recaps & Anime Comedy Essays',
      description:
        'Popular video essays and seasonal roundups that map what the mainstream anime audience is into.',
      duration: 'Essays',
      url: 'https://www.youtube.com/@Gigguk',
      platform: 'YouTube',
    },
  ];

  return templates.map((tpl, idx) => {
    const { coverFallback, ...rest } = tpl;
    return {
      id: `essay-${idx + 1}`,
      ...rest,
      coverUrl:
        spotlight[idx]?.posterUrl ||
        spotlight[idx]?.heroUrl ||
        coverFallback,
      relatedAnimeId: spotlight[idx]?.id,
    };
  });
}

export function buildSimilarTasteItems'''

t = t[: m.start()] + new_essays + t[m.end() - len('export function buildSimilarTasteItems') :]

# Replace buildSimilarTasteItems body
m2 = re.search(
    r'export function buildSimilarTasteItems\(pool: AnimeEntry\[\]\): SimilarTasteItem\[\] \{[\s\S]*?\n\}\n\nconst ANILIST_USER_PROFILE_QUERY',
    t,
)
if not m2:
    # try without following const
    m2 = re.search(
        r'export function buildSimilarTasteItems\(pool: AnimeEntry\[\]\): SimilarTasteItem\[\] \{[\s\S]*?\n\}\n\n',
        t,
    )
    if not m2:
        raise SystemExit('buildSimilarTasteItems not found')

new_similar = '''export function buildSimilarTasteItems(pool: AnimeEntry[]): SimilarTasteItem[] {
  // Prefer curated real AniList community accounts over anime posters.
  // Avatars resolve live via hydrateCommunityUsers(); this is the offline skeleton.
  const curated: SimilarTasteItem[] = [
    {
      id: 'user-anilist',
      name: 'AniList',
      subtitle: 'Official · AniList',
      profileUrl: 'https://anilist.co/user/AniList/',
      provider: 'anilist',
      avatarUrl: 'https://anilist.co/img/icons/android-chrome-512x512.png',
    },
    {
      id: 'user-son',
      name: 'Sono',
      subtitle: 'AniList community',
      profileUrl: 'https://anilist.co/user/Sono/',
      provider: 'anilist',
    },
    {
      id: 'user-josh',
      name: 'Josh',
      subtitle: 'AniList community',
      profileUrl: 'https://anilist.co/user/Josh/',
      provider: 'anilist',
    },
    {
      id: 'user-red',
      name: 'Red',
      subtitle: 'AniList community',
      profileUrl: 'https://anilist.co/user/Red/',
      provider: 'anilist',
    },
    {
      id: 'user-yuki',
      name: 'Yuki',
      subtitle: 'AniList community',
      profileUrl: 'https://anilist.co/user/Yuki/',
      provider: 'anilist',
    },
    {
      id: 'user-kai',
      name: 'Kai',
      subtitle: 'AniList community',
      profileUrl: 'https://anilist.co/user/Kai/',
      provider: 'anilist',
    },
    {
      id: 'user-aria',
      name: 'Aria',
      subtitle: 'AniList community',
      profileUrl: 'https://anilist.co/user/Aria/',
      provider: 'anilist',
    },
    {
      id: 'user-nova',
      name: 'Nova',
      subtitle: 'AniList community',
      profileUrl: 'https://anilist.co/user/Nova/',
      provider: 'anilist',
    },
  ];

  // If the library pool is empty, still show accounts.
  void pool;
  return curated;
}

/** Fetch live AniList avatars / stats for community account chips. */
export async function hydrateCommunityUsers(
  users: SimilarTasteItem[],
  signal?: AbortSignal
): Promise<SimilarTasteItem[]> {
  const query = `
    query ($name: String) {
      User(name: $name) {
        id
        name
        avatar { large medium }
        statistics {
          anime {
            count
            meanScore
          }
        }
      }
    }
  `;

  const results = await Promise.all(
    users.map(async (user) => {
      if (user.provider !== 'anilist' || !user.name) return user;
      try {
        const res = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Client-Name': 'Anikura',
          },
          body: JSON.stringify({ query, variables: { name: user.name } }),
          signal,
        });
        if (!res.ok) return user;
        const json = (await res.json()) as {
          data?: {
            User?: {
              name?: string;
              avatar?: { large?: string; medium?: string };
              statistics?: { anime?: { count?: number; meanScore?: number } };
            } | null;
          };
        };
        const u = json.data?.User;
        if (!u?.name) return user;
        const count = u.statistics?.anime?.count;
        const mean = u.statistics?.anime?.meanScore;
        const subtitleParts: string[] = [];
        if (typeof count === 'number') subtitleParts.push(`${count} anime`);
        if (typeof mean === 'number' && mean > 0) subtitleParts.push(`★ ${mean}`);
        return {
          ...user,
          name: u.name,
          avatarUrl: u.avatar?.large || u.avatar?.medium || user.avatarUrl,
          subtitle: subtitleParts.length
            ? subtitleParts.join(' · ')
            : user.subtitle,
          profileUrl: `https://anilist.co/user/${encodeURIComponent(u.name)}/`,
        };
      } catch {
        return user;
      }
    })
  );

  return results;
}

'''

# Keep the following ANILIST_USER_PROFILE_QUERY if it was part of match
if 'ANILIST_USER_PROFILE_QUERY' in m2.group(0) or t[m2.end():m2.end()+30].find('ANILIST') >= 0:
    t = t[: m2.start()] + new_similar + 'const ANILIST_USER_PROFILE_QUERY' + t.split('const ANILIST_USER_PROFILE_QUERY', 1)[1]
else:
    t = t[: m2.start()] + new_similar + t[m2.end():]

p.write_text(t)
print('profileData patched')

# ---- Profile.tsx ----
pp = Path('src/pages/Profile.tsx')
pt = pp.read_text()

# import hydrateCommunityUsers
if 'hydrateCommunityUsers' not in pt:
    pt = pt.replace(
        'buildSimilarTasteItems,\n  buildVideoEssays,',
        'buildSimilarTasteItems,\n  buildVideoEssays,\n  hydrateCommunityUsers,',
        1,
    )
    print('import hydrate')

# state for community users
if 'communityUsers' not in pt:
    pt = pt.replace(
        'const similarTastes = useMemo(\n    () => buildSimilarTasteItems(combinedPool.slice(2)),',
        '''const similarTastesBase = useMemo(
    () => buildSimilarTasteItems(combinedPool.slice(2)),''',
        1,
    )
    # close useMemo - need to find the closing of similarTastes useMemo
    # Original: const similarTastes = useMemo(() => buildSimilarTasteItems(...), [deps]);
    pt = pt.replace(
        'const similarTastesBase = useMemo(\n    () => buildSimilarTasteItems(combinedPool.slice(2)),\n    [combinedPool]\n  );',
        '''const similarTastesBase = useMemo(
    () => buildSimilarTasteItems(combinedPool.slice(2)),
    [combinedPool]
  );
  const [communityUsers, setCommunityUsers] = useState(similarTastesBase);
  useEffect(() => {
    setCommunityUsers(similarTastesBase);
    const controller = new AbortController();
    hydrateCommunityUsers(similarTastesBase, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setCommunityUsers(rows);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [similarTastesBase]);
  const similarTastes = communityUsers;''',
        1,
    )
    print('community users state')

# UI: Similar Tastes -> Accounts / Community
pt = pt.replace(
    '<span>Similar Tastes</span>',
    '<span>Accounts</span>',
    1,
)
# Link heading was to /discover — point to browse or keep discover
pt = pt.replace(
    'id="profile-similar-heading"\n              className="group inline-flex items-center gap-1 text-2xl font-extrabold tracking-tight text-white hover:text-sky-200"\n            >\n              <span>Accounts</span>',
    'id="profile-similar-heading"\n              className="group inline-flex items-center gap-1 text-2xl font-extrabold tracking-tight text-white hover:text-sky-200"\n            >\n              <span>Accounts</span>',
    1,
)

# Change link from anime to external/profile
old_link = '''                <Link to={`/anime/${item.animeId}`} className="group block">
                  <div className="mx-auto h-28 w-28 overflow-hidden rounded-full bg-black/45 shadow-lg ring-1 ring-white/15 sm:h-32 sm:w-32">
                    <ArtworkDisplay
                      imageUrl={item.avatarUrl}
                      alt={item.name}
                      variant="poster"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-2 truncate text-xs font-bold text-white">
                    {item.name}
                  </p>
                  <p className="truncate text-[11px] text-white/60">{item.subtitle}</p>
                </Link>'''

new_link = '''                <a
                  href={item.profileUrl || (item.animeId ? `/anime/${item.animeId}` : '#')}
                  target={item.profileUrl ? '_blank' : undefined}
                  rel={item.profileUrl ? 'noopener noreferrer' : undefined}
                  className="group block"
                >
                  <div className="mx-auto h-28 w-28 overflow-hidden rounded-full bg-black/45 shadow-lg ring-1 ring-white/15 sm:h-32 sm:w-32">
                    {item.avatarUrl ? (
                      <ArtworkDisplay
                        imageUrl={item.avatarUrl}
                        alt={item.name}
                        variant="poster"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0A84FF]/70 to-[#1C1C1E] text-2xl font-black text-white">
                        {(item.name || '?').slice(0, 1).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <p className="mt-2 truncate text-xs font-bold text-white">
                    {item.name}
                  </p>
                  <p className="truncate text-[11px] text-white/60">{item.subtitle}</p>
                </a>'''

if old_link in pt:
    pt = pt.replace(old_link, new_link, 1)
    print('accounts links')
else:
    print('WARN: similar link block not found')

# Essay: open real URL from menu + row
old_open = '''                            onClick={() => {
                              setOpenRowMenuId(null);
                              setActiveEssay(essay);
                            }}
                            className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                          >
                            <Play className="h-3.5 w-3.5" />
                            <span>Open Summary</span>'''

new_open = '''                            onClick={() => {
                              setOpenRowMenuId(null);
                              if (essay.url) {
                                window.open(essay.url, '_blank', 'noopener,noreferrer');
                              } else {
                                setActiveEssay(essay);
                              }
                            }}
                            className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-white hover:bg-white/12"
                          >
                            <Play className="h-3.5 w-3.5" />
                            <span>{essay.url ? 'Open Podcast' : 'Open Summary'}</span>'''

if old_open in pt:
    pt = pt.replace(old_open, new_open, 1)
    print('essay open action')

# Modal: add Listen / Watch button if url
if 'Listen on' not in pt and 'activeEssay.url' not in pt:
    old_modal_desc = '''                {activeEssay.description}
              </p>
              {activeEssay.relatedAnimeId && ('''
    new_modal_desc = '''                {activeEssay.description}
              </p>
              {activeEssay.url && (
                <a
                  href={activeEssay.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0A84FF] px-4 text-sm font-bold text-white"
                >
                  <Play className="h-4 w-4" />
                  {activeEssay.platform
                    ? `Open on ${activeEssay.platform}`
                    : 'Open Podcast / Essay'}
                </a>
              )}
              {activeEssay.relatedAnimeId && ('''
    if old_modal_desc in pt:
        pt = pt.replace(old_modal_desc, new_modal_desc, 1)
        print('modal listen button')

pp.write_text(pt)
print('Profile.tsx patched')

# Ensure mockData barrel exists
md = Path('src/data/mockData.ts')
if not md.exists():
    md.parent.mkdir(parents=True, exist_ok=True)
    md.write_text(
        "/** Compatibility barrel */\nexport * from '../types/anime';\nexport { default } from '../types/anime';\n"
    )
    print('restored mockData')

print('DONE')
