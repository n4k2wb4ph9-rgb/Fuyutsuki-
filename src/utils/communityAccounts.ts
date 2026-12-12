import type { AnimeEntry } from '../data/mockData';
import type { SimilarTasteItem, VideoEssayItem } from './profileData';

export function buildVideoEssays(pool: AnimeEntry[]): VideoEssayItem[] {
  const spotlight = pool.slice(0, 6);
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

  return templates.map((tpl, idx) => ({
    id: `essay-${idx + 1}`,
    ...tpl,
    coverUrl: spotlight[idx]?.posterUrl || spotlight[idx]?.heroUrl || tpl.coverFallback,
    relatedAnimeId: spotlight[idx]?.id,
  }));
}

export function buildSimilarTasteItems(_pool: AnimeEntry[]): SimilarTasteItem[] {
  return [
    {
      id: 'user-anilist',
      name: 'AniList',
      subtitle: 'Official · AniList',
      profileUrl: 'https://anilist.co/user/AniList/',
      provider: 'anilist',
      avatarUrl: 'https://anilist.co/img/icons/android-chrome-512x512.png',
    },
    {
      id: 'user-sono',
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
}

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

  return Promise.all(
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
        const parts: string[] = [];
        if (typeof count === 'number') parts.push(`${count} anime`);
        if (typeof mean === 'number' && mean > 0) parts.push(`★ ${mean}`);
        return {
          ...user,
          name: u.name,
          avatarUrl: u.avatar?.large || u.avatar?.medium || user.avatarUrl,
          subtitle: parts.length ? parts.join(' · ') : user.subtitle,
          profileUrl: `https://anilist.co/user/${encodeURIComponent(u.name)}/`,
        };
      } catch {
        return user;
      }
    })
  );
}
