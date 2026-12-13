import type { AnimeEntry } from '../data/mockData';
import type { SimilarTasteItem, VideoEssayItem } from './profileData';

/**
 * Podcast / essay cards for Profile.
 * Descriptions + artwork come from Apple Podcasts / YouTube channel pages.
 */
export function buildVideoEssays(pool: AnimeEntry[]): VideoEssayItem[] {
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
      title: 'Anime & pop culture analysis',
      description:
        "Geoff Thew makes a living analyzing anime and other pop culture from the comfort of his mother's basement — openings, endings, seasonal breakdowns, and industry essays.",
      duration: 'YouTube',
      url: 'https://www.youtube.com/@MothersBasement',
      platform: 'YouTube',
      coverUrl:
        'https://yt3.googleusercontent.com/ytc/AIdro_mf9reSjYm5GJHCk_cfF6KUHlw978Qt1aKVnp0eMCScaA4=s900-c-k-c0x00ffffff-no-rj',
    },
    {
      episodeBadge: 'YT',
      showName: 'Gigguk',
      title: 'Anime comedy essays & season recaps',
      description:
        'Just a guy who likes to talk about Anime and has been doing it for way too long — comedy-driven essays and seasonal roundups.',
      duration: 'YouTube',
      url: 'https://www.youtube.com/@Gigguk',
      platform: 'YouTube',
      coverUrl:
        'https://yt3.googleusercontent.com/ex06TVdD67trgeP-PKsnz48deASh64ktURCTVJ1i4eIq_U4Px0c0ATNRxCSyiV9jJEyWdH6gtw=s900-c-k-c0x00ffffff-no-rj',
    },
    {
      episodeBadge: 'YT',
      showName: 'Glass Reflection',
      title: 'Anime reviews and shorts',
      description:
        'A series of Anime reviews and shorts placed on the internet for your enjoyment — thoughtful long-form analysis of direction, theme, and adaptation craft.',
      duration: 'YouTube',
      url: 'https://www.youtube.com/@GlassReflection',
      platform: 'YouTube',
      coverUrl:
        'https://yt3.googleusercontent.com/ytc/AIdro_nbw5H-NYzcnJsvLVzPb-NaZhCHeQroNSla7U79iLb7jCw=s900-c-k-c0x00ffffff-no-rj',
    },
  ];

  if (pool.length === 0) {
    return shows.map((show, idx) => ({ id: `essay-${idx + 1}`, ...show }));
  }

  return pool.slice(0, 6).map((anime, idx) => {
    const show = shows[idx % shows.length];
    return {
      id: `essay-${anime.id}`,
      ...show,
      title: `For fans of ${anime.title}`,
      description: `${show.description} Suggested because ${anime.title} appears in this profile's anime list.`,
      coverUrl: anime.posterUrl || anime.heroUrl || show.coverUrl,
      relatedAnimeId: anime.id,
    };
  });
}

interface ApplePodcastEpisode {
  trackId?: number;
  trackName?: string;
  collectionName?: string;
  artistName?: string;
  artworkUrl600?: string;
  artworkUrl160?: string;
  trackViewUrl?: string;
  description?: string;
}

export async function fetchRelatedPodcastEpisodes(
  anime: AnimeEntry[],
  signal?: AbortSignal
): Promise<VideoEssayItem[]> {
  const recommendations = buildVideoEssays(anime);
  if (anime.length === 0) return recommendations;

  const matches = await Promise.all(
    anime.slice(0, 6).map(async (entry, index) => {
      try {
        const params = new URLSearchParams({
          term: entry.title,
          media: 'podcast',
          entity: 'podcastEpisode',
          limit: '5',
        });
        const response = await fetch(
          `https://itunes.apple.com/search?${params.toString()}`,
          { signal }
        );
        if (!response.ok) return null;
        const payload = (await response.json()) as {
          results?: ApplePodcastEpisode[];
        };
        const episode = payload.results?.find(
          (result) => result.trackName?.trim() && result.trackViewUrl
        );
        if (!episode) return null;

        const fallback = recommendations[index];
        return {
          id: `podcast-${episode.trackId ?? entry.id}`,
          episodeBadge: 'Episode',
          showName: episode.collectionName || episode.artistName || 'Anime Podcast',
          title: episode.trackName!,
          description:
            episode.description ||
            `This podcast episode was found while searching for ${entry.title}.`,
          duration: 'Podcast',
          url: episode.trackViewUrl,
          platform: 'Apple Podcasts',
          coverUrl:
            episode.artworkUrl600 ||
            episode.artworkUrl160 ||
            fallback?.coverUrl,
          relatedAnimeId: entry.id,
        } satisfies VideoEssayItem;
      } catch {
        return null;
      }
    })
  );

  const unique = new Map<string, VideoEssayItem>();
  for (const [index, item] of matches.entries()) {
    const result = item || recommendations[index];
    if (result && !unique.has(result.id)) unique.set(result.id, result);
  }
  return Array.from(unique.values());
}

/** In-app account chips — routes to /u/:username (same Profile UI). */
export function buildSimilarTasteItems(_pool: AnimeEntry[]): SimilarTasteItem[] {
  void _pool;
  return [
    { id: 'user-sono', name: 'Sono', subtitle: 'AniList community', profileUrl: '/u/Sono', provider: 'anilist' },
    { id: 'user-josh', name: 'Josh', subtitle: 'AniList community', profileUrl: '/u/Josh', provider: 'anilist' },
    { id: 'user-red', name: 'Red', subtitle: 'AniList community', profileUrl: '/u/Red', provider: 'anilist' },
    { id: 'user-yuki', name: 'Yuki', subtitle: 'AniList community', profileUrl: '/u/Yuki', provider: 'anilist' },
    { id: 'user-kai', name: 'Kai', subtitle: 'AniList community', profileUrl: '/u/Kai', provider: 'anilist' },
    { id: 'user-aria', name: 'Aria', subtitle: 'AniList community', profileUrl: '/u/Aria', provider: 'anilist' },
    { id: 'user-nova', name: 'Nova', subtitle: 'AniList community', profileUrl: '/u/Nova', provider: 'anilist' },
    { id: 'user-ren', name: 'Ren', subtitle: 'AniList community', profileUrl: '/u/Ren', provider: 'anilist' },
  ];
}


/** Live active AniList users from recent list activity (global feed). */
export async function fetchActiveAniListUsers(
  limit: number = 32,
  signal?: AbortSignal
): Promise<SimilarTasteItem[]> {
  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        activities(type: ANIME_LIST, sort: ID_DESC) {
          ... on ListActivity {
            user {
              id
              name
              avatar { large medium }
              bannerImage
              statistics {
                anime {
                  count
                  meanScore
                }
              }
            }
          }
        }
      }
    }
  `;

  try {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Client-Name': 'Anikura',
      },
      body: JSON.stringify({
        query,
        variables: { page: 1, perPage: Math.min(Math.max(limit * 3, 30), 50) },
      }),
      signal,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: {
        Page?: {
          activities?: Array<{
            user?: {
              id?: number;
              name?: string;
              avatar?: { large?: string; medium?: string };
              bannerImage?: string | null;
              statistics?: { anime?: { count?: number; meanScore?: number } };
            } | null;
          } | null> | null;
        } | null;
      };
    };

    const seen = new Set<string>();
    const out: SimilarTasteItem[] = [];
    for (const act of json.data?.Page?.activities ?? []) {
      const u = act?.user;
      if (!u?.name || seen.has(u.name.toLowerCase())) continue;
      seen.add(u.name.toLowerCase());
      const count = u.statistics?.anime?.count;
      const mean = u.statistics?.anime?.meanScore;
      const parts: string[] = [];
      if (typeof count === 'number') parts.push(`${count} anime`);
      if (typeof mean === 'number' && mean > 0) parts.push(`★ ${Math.round(mean)}`);
      out.push({
        id: `al-${u.id ?? u.name}`,
        name: u.name,
        subtitle: parts.length ? parts.join(' · ') : 'Active on AniList',
        avatarUrl: u.avatar?.large || u.avatar?.medium,
        profileUrl: `/u/${encodeURIComponent(u.name)}`,
        provider: 'anilist',
      });
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return [];
  }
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
          profileUrl: `/u/${encodeURIComponent(u.name)}`,
        };
      } catch {
        return user;
      }
    })
  );
}

/** Select a wrapping window so rotation never duplicates accounts within a batch. */
export function rotateCommunityUsers(users: SimilarTasteItem[], offset: number, size: number): SimilarTasteItem[] {
  if (!users.length || size <= 0) return [];
  const start = ((Math.floor(offset) % users.length) + users.length) % users.length;
  return Array.from({ length: Math.min(Math.floor(size), users.length) }, (_, index) => users[(start + index) % users.length]);
}
