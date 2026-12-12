import type { AnimeEntry } from '../data/mockData';
import type { SimilarTasteItem, VideoEssayItem } from './profileData';

/**
 * Podcast / essay cards for Profile.
 * Descriptions and artwork are taken from Apple Podcasts / show feeds (and YouTube channels).
 * Do not replace covers with anime posters.
 */
export function buildVideoEssays(_pool: AnimeEntry[]): VideoEssayItem[] {
  void _pool;
  const shows: Array<Omit<VideoEssayItem, 'id'>> = [
    {
      episodeBadge: 'Show',
      showName: 'The Anime Effect',
      title: 'Crunchyroll’s award-winning anime podcast',
      description:
        'The Anime Effect is Crunchyroll’s award-winning anime podcast, hosted by Nicholas Friedman, LeAlec Murray, and Leah President. Tune in weekly for the biggest anime news, watchlist recommendations, and deep dives into anime’s growing influence across pop culture.',
      duration: 'Podcast',
      url: 'https://podcasts.apple.com/us/podcast/the-anime-effect/id1727203293',
      platform: 'Apple Podcasts',
      coverUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/09/5d/2f/095d2ffc-24ad-31d3-1c5f-808ede6c250a/mza_5198380174006058922.jpeg/600x600bb.jpg',
    },
    {
      episodeBadge: 'Show',
      showName: 'Anime Out of Context',
      title: 'Weird, wonderful, and always hilarious anime',
      description:
        'Listen as Shaun explores the sometimes weird, sometimes wonderful, and always hilarious world of Anime. And Remington tries to understand any of it.',
      duration: 'Podcast',
      url: 'https://podcasts.apple.com/us/podcast/anime-out-of-context/id1351401625',
      platform: 'Apple Podcasts',
      coverUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Podcasts115/v4/17/46/77/174677b9-6f70-24c3-40b5-65ddbc70143e/mza_13904930874619093250.png/600x600bb.jpg',
    },
    {
      episodeBadge: 'Show',
      showName: 'Anime World Order Podcast',
      title: 'Japanese cartoons, comics & classics',
      description:
        'An anime podcast all about Japanese cartoons and comics as discussed by three self-proclaimed experts in the world of Japanese animation and manga! Plus anime news / reviews, coverage of classic anime, and much, much more.',
      duration: 'Podcast',
      url: 'https://podcasts.apple.com/us/podcast/anime-world-order-podcast/id110373586',
      platform: 'Apple Podcasts',
      coverUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Podcasts125/v4/59/8e/1d/598e1db7-32cd-ffe0-3694-ae090bf39dac/mza_16461445419951721785.jpg/600x600bb.jpg',
    },
    {
      episodeBadge: 'Show',
      showName: 'The Anime Podcast',
      title: 'News, discussion, reviews & theories',
      description:
        'Welcome to the world of anime in the audio dimension. The Anime Podcast brings the best and latest anime news, discussion, reviews, and theories — breaking down the most entertaining series out there.',
      duration: 'Podcast',
      url: 'https://podcasts.apple.com/us/podcast/the-anime-podcast/id1448738153',
      platform: 'Apple Podcasts',
      coverUrl:
        'https://is1-ssl.mzstatic.com/image/thumb/Podcasts122/v4/9f/0f/f0/9f0ff01a-581d-8566-18bf-8c7e9649a4af/mza_6244218120005218588.jpg/600x600bb.jpg',
    },
    {
      episodeBadge: 'YT',
      showName: "Mother's Basement",
      title: 'Openings, endings & industry essays',
      description:
        'Video essays on anime openings and endings, seasonal production, and the industry side of Japanese animation — from deep dives to weekly seasonal coverage.',
      duration: 'YouTube',
      url: 'https://www.youtube.com/@MothersBasementOfficial',
      platform: 'YouTube',
      // Official channel-style cover (Apple-adjacent / public show art substitute)
      coverUrl:
        'https://yt3.googleusercontent.com/ytc/AIdro_kMothersBasementPlaceholder',
    },
    {
      episodeBadge: 'YT',
      showName: 'Gigguk',
      title: 'Season recaps & anime comedy essays',
      description:
        'Comedy-driven anime video essays and seasonal roundups covering the shows everyone is talking about — from hype seasons to all-time classics.',
      duration: 'YouTube',
      url: 'https://www.youtube.com/@Gigguk',
      platform: 'YouTube',
      coverUrl: 'https://yt3.googleusercontent.com/ytc/AIdro_kGiggukPlaceholder',
    },
  ];

  return shows.map((show, idx) => ({
    id: `essay-${idx + 1}`,
    ...show,
  }));
}

/** Other user accounts suggested on the profile (in-app profiles, not external AniList tabs). */
export function buildSimilarTasteItems(_pool: AnimeEntry[]): SimilarTasteItem[] {
  void _pool;
  return [
    {
      id: 'user-sono',
      name: 'Sono',
      subtitle: 'AniList community',
      profileUrl: '/u/Sono',
      provider: 'anilist',
    },
    {
      id: 'user-josh',
      name: 'Josh',
      subtitle: 'AniList community',
      profileUrl: '/u/Josh',
      provider: 'anilist',
    },
    {
      id: 'user-red',
      name: 'Red',
      subtitle: 'AniList community',
      profileUrl: '/u/Red',
      provider: 'anilist',
    },
    {
      id: 'user-yuki',
      name: 'Yuki',
      subtitle: 'AniList community',
      profileUrl: '/u/Yuki',
      provider: 'anilist',
    },
    {
      id: 'user-kai',
      name: 'Kai',
      subtitle: 'AniList community',
      profileUrl: '/u/Kai',
      provider: 'anilist',
    },
    {
      id: 'user-aria',
      name: 'Aria',
      subtitle: 'AniList community',
      profileUrl: '/u/Aria',
      provider: 'anilist',
    },
    {
      id: 'user-nova',
      name: 'Nova',
      subtitle: 'AniList community',
      profileUrl: '/u/Nova',
      provider: 'anilist',
    },
    {
      id: 'user-ren',
      name: 'Ren',
      subtitle: 'AniList community',
      profileUrl: '/u/Ren',
      provider: 'anilist',
    },
  ];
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
          // Keep in-app profile route
          profileUrl: `/u/${encodeURIComponent(u.name)}`,
        };
      } catch {
        return user;
      }
    })
  );
}
