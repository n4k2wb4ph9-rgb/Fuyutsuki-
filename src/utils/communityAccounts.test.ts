import test from 'node:test';
import assert from 'node:assert/strict';
import { createFallbackAnimeEntry } from '../data/mockData';
import {
  buildVideoEssays,
  fetchActiveAniListUsers,
  fetchRelatedPodcastEpisodes,
} from './communityAccounts';

test('fetchActiveAniListUsers deduplicates active profiles and preserves AniList usernames', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        data: {
          Page: {
            activities: [
              {
                user: {
                  id: 42,
                  name: 'ExactUser',
                  avatar: { large: 'https://img.example/user.jpg' },
                  statistics: { anime: { count: 123, meanScore: 78.4 } },
                },
              },
              {
                user: {
                  id: 42,
                  name: 'ExactUser',
                  avatar: { large: 'https://img.example/user.jpg' },
                  statistics: { anime: { count: 123, meanScore: 78.4 } },
                },
              },
            ],
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )) as typeof fetch;

  try {
    const users = await fetchActiveAniListUsers(40);
    assert.equal(users.length, 1);
    assert.equal(users[0].name, 'ExactUser');
    assert.equal(users[0].avatarUrl, 'https://img.example/user.jpg');
    assert.equal(users[0].subtitle, '123 anime · ★ 78');
    assert.equal(users[0].profileUrl, '/u/ExactUser');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('profile podcast recommendations follow the profile anime and use matching Apple episodes', async () => {
  const anime = {
    ...createFallbackAnimeEntry('season-test'),
    title: 'Season Test',
    posterUrl: 'https://img.example/season-test.jpg',
  };
  const previousFetch = globalThis.fetch;
  let searchTerm = '';
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    searchTerm = url.searchParams.get('term') || '';
    return new Response(
      JSON.stringify({
        results: [
          {
            trackId: 7,
            trackName: `Discussion of ${anime.title}`,
            collectionName: 'Anime Podcast',
            artworkUrl600: 'https://img.example/podcast.jpg',
            trackViewUrl: 'https://podcasts.apple.com/episode/7',
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const fallback = buildVideoEssays([anime]);
    assert.equal(fallback[0].relatedAnimeId, anime.id);
    assert.match(fallback[0].title, new RegExp(anime.title));

    const episodes = await fetchRelatedPodcastEpisodes([anime]);
    assert.equal(searchTerm, anime.title);
    assert.equal(episodes.length, 1);
    assert.equal(episodes[0].title, `Discussion of ${anime.title}`);
    assert.equal(episodes[0].relatedAnimeId, anime.id);
    assert.equal(episodes[0].url, 'https://podcasts.apple.com/episode/7');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('community rotation wraps without duplicate accounts in a batch', async () => {
  const { rotateCommunityUsers } = await import('./communityAccounts');
  const users = ['A', 'B', 'C'].map((name) => ({ id: name, name, subtitle: '' }));
  assert.deepEqual(rotateCommunityUsers(users, 2, 2).map((u) => u.name), ['C', 'A']);
  assert.deepEqual(rotateCommunityUsers(users, 5, 8).map((u) => u.name), ['C', 'A', 'B']);
  assert.deepEqual(rotateCommunityUsers([], 0, 8), []);
});
