import test from 'node:test';
import assert from 'node:assert/strict';
import type { AnimeEntry } from '../data/mockData';
import {
  buildLibraryEpisodes,
  buildLibraryPlaylists,
  buildLibrarySeriesList,
  buildRecentlyWatchedOrAdded,
  buildStudioSummaries,
  createCustomListObject,
  getInitials,
  groupEpisodesAlphabetically,
  toggleDownloadedId,
} from './libraryData';

function makeAnime(overrides: Partial<AnimeEntry> & { id: string; title: string }): AnimeEntry {
  return {
    id: overrides.id,
    title: overrides.title,
    genre: overrides.genre || 'Action',
    genres: overrides.genres || ['Action'],
    categoryLabel: 'Series',
    releaseYear: overrides.releaseYear || '2025',
    rating: 'TV-14',
    studio: overrides.studio || 'MAPPA',
    regionOfOrigin: 'Japan',
    badges: ['HD'],
    synopsis: 'Synopsis',
    posterUrl: overrides.posterUrl || `https://img.example/${overrides.id}.jpg`,
    artTheme: {
      from: '#111',
      via: '#222',
      to: '#000',
      accent: '#0A84FF',
      motif: 'blades',
    },
    seasons: overrides.seasons || [
      {
        seasonNumber: 1,
        label: 'Season 1',
        episodes: [
          {
            number: 1,
            title: `${overrides.title} Opening`,
            duration: '24m',
            description: 'Ep 1',
            artTheme: {
              from: '#111',
              via: '#222',
              to: '#000',
              accent: '#0A84FF',
              motif: 'blades',
            },
          },
        ],
      },
    ],
    relatedIds: [],
    cast: [],
    mediaFormat: overrides.mediaFormat,
  };
}

const SAMPLE_POOL: AnimeEntry[] = [
  makeAnime({ id: '1', title: 'Attack on Titan', studio: 'WIT Studio' }),
  makeAnime({ id: '2', title: 'Jujutsu Kaisen', studio: 'MAPPA' }),
  makeAnime({ id: '3', title: 'Chainsaw Man', studio: 'MAPPA' }),
  makeAnime({ id: '4', title: 'Frieren', studio: 'Madhouse' }),
];

test('getInitials formats single and multi-word names cleanly', () => {
  assert.equal(getInitials('Gardelyn Gonzalez'), 'GG');
  assert.equal(getInitials('Hayase'), 'HA');
  assert.equal(getInitials(''), 'GG');
});

test('buildLibraryPlaylists pins Favorite Episodes first and filters downloaded lists', () => {
  const custom = createCustomListObject({ name: 'Weekend Picks', animeIds: ['1'] });
  const rows = buildLibraryPlaylists({
    favoriteIds: ['2'],
    watchStatusMap: { '1': 'watching' },
    followingIds: ['3'],
    customLists: [custom],
    userName: 'Hayase',
    catalogPool: SAMPLE_POOL,
  });

  assert.equal(rows[0].title, 'Favorite Episodes');
  assert.equal(rows[0].isFavoriteTile, true);
  assert.ok(rows.some((r) => r.title === 'Weekend Picks' && r.isCustom));

  const downloadedOnly = buildLibraryPlaylists({
    favoriteIds: ['2'],
    watchStatusMap: {},
    followingIds: [],
    customLists: [{ ...custom, isDownloaded: false }],
    userName: 'Hayase',
    downloadedOnly: true,
    catalogPool: SAMPLE_POOL,
  });

  assert.ok(downloadedOnly.every((r) => r.isDownloaded));
});

test('buildLibraryPlaylists maps each AniList list to a creator and artwork card', () => {
  const rows = buildLibraryPlaylists({
    favoriteIds: [],
    watchStatusMap: {},
    followingIds: [],
    customLists: [],
    userName: 'AniList Name',
    aniListUserName: 'AniList Username',
    useAniListAccountData: true,
    aniListLists: [
      {
        id: 'anilist-list-picks-1',
        name: 'Late Night Picks',
        isCustomList: true,
        entries: [
          {
            animeId: '21',
            status: 'CURRENT',
            progress: 4,
            score: 0,
            title: 'Real Anime',
            coverImage: 'https://img.example/real-anime-xl.jpg',
            episodes: 12,
            duration: 24,
            studio: 'Madhouse',
          },
        ],
      },
    ],
    catalogPool: SAMPLE_POOL,
  });
  const list = rows.find((row) => row.id === 'anilist-list-picks-1');

  assert.ok(list);
  assert.equal(list.title, 'Late Night Picks');
  assert.equal(list.subtitle, 'Created by AniList Username');
  assert.equal(list.coverUrl, 'https://img.example/real-anime-xl.jpg');
  assert.equal(list.count, 1);
  assert.equal(list.targetRoute, '/profile/playlist/anilist-list-picks-1');
  assert.equal(list.isAniList, true);
  assert.deepEqual(rows.map((row) => row.id), ['favorite-episodes', 'anilist-list-picks-1']);
});

test('buildLibraryPlaylists omits empty AniList lists and keeps populated default/custom lists', () => {
  const rows = buildLibraryPlaylists({
    favoriteIds: [],
    watchStatusMap: {},
    followingIds: [],
    customLists: [],
    userName: 'AniList Name',
    useAniListAccountData: true,
    aniListLists: [
      {
        id: 'anilist-list-dropped-empty',
        name: 'Dropped',
        isCustomList: false,
        status: 'DROPPED',
        entries: [],
      },
      {
        id: 'anilist-list-custom-empty',
        name: 'Empty Custom List',
        isCustomList: true,
        entries: [],
      },
      {
        id: 'anilist-list-completed',
        name: 'Completed',
        isCustomList: false,
        status: 'COMPLETED',
        entries: [
          {
            animeId: '21',
            status: 'COMPLETED',
            progress: 12,
            score: 8,
            title: 'Completed Anime',
            coverImage: 'https://img.example/completed-xl.jpg',
          },
        ],
      },
    ],
    catalogPool: SAMPLE_POOL,
  });

  assert.deepEqual(rows.map((row) => row.id), ['favorite-episodes', 'anilist-list-completed']);
});

test('buildStudioSummaries deduplicates studios and counts series accurately', () => {
  const studios = buildStudioSummaries({
    pool: SAMPLE_POOL,
    sortMode: 'title',
  });

  assert.equal(studios.length, 3);
  assert.deepEqual(
    studios.map((s) => s.name),
    ['Madhouse', 'MAPPA', 'WIT Studio']
  );
  const mappa = studios.find((s) => s.name === 'MAPPA');
  assert.equal(mappa?.seriesCount, 2);
});

test('buildLibrarySeriesList filters by studio and downloaded ids and sorts alphabetically', () => {
  const byStudio = buildLibrarySeriesList({
    pool: SAMPLE_POOL,
    studioFilter: 'MAPPA',
    sortMode: 'title',
  });
  assert.deepEqual(
    byStudio.map((a) => a.title),
    ['Chainsaw Man', 'Jujutsu Kaisen']
  );

  const downloaded = buildLibrarySeriesList({
    pool: SAMPLE_POOL,
    downloadedIds: ['4', '1'],
    downloadedOnly: true,
    sortMode: 'title',
  });
  assert.deepEqual(
    downloaded.map((a) => a.id),
    ['1', '4']
  );
});

test('buildLibraryEpisodes and groupEpisodesAlphabetically create A-Z buckets and letter rail', () => {
  const episodes = buildLibraryEpisodes({
    pool: SAMPLE_POOL,
    watchedEpisodes: { '1:s1:e1': true },
    downloadedIds: ['1'],
    episodesPerSeries: 2,
  });

  assert.ok(episodes.length >= 4);
  assert.equal(episodes[0].isWatched, true);
  assert.equal(episodes[0].isDownloaded, true);

  const { groups, letters } = groupEpisodesAlphabetically(episodes, 'title');
  assert.deepEqual(letters, ['A', 'C', 'F', 'J']);
  assert.equal(groups[0].letter, 'A');
  assert.ok(groups[0].items.every((i) => i.title.startsWith('A')));
});

test('buildRecentlyWatchedOrAdded mixes anime covers with Favorite Episodes star tile', () => {
  const playlists = buildLibraryPlaylists({
    favoriteIds: ['1'],
    watchStatusMap: {},
    followingIds: [],
    customLists: [],
    userName: 'Hayase',
    catalogPool: SAMPLE_POOL,
  });

  const recent = buildRecentlyWatchedOrAdded({
    pool: SAMPLE_POOL,
    playlists,
    watchHistory: [],
    userName: 'Hayase',
    limit: 8,
  });

  assert.equal(recent.length, 8);
  assert.equal(recent[0].kind, 'anime');
  assert.equal(recent[1].kind, 'anime');
  assert.equal(recent[2].kind, 'list');
  assert.equal(recent[2].isFavoriteTile, true);
});

test('toggleDownloadedId adds and removes IDs idempotently', () => {
  const added = toggleDownloadedId(['1'], '2');
  assert.deepEqual(added, ['2', '1']);
  const removed = toggleDownloadedId(added, '2');
  assert.deepEqual(removed, ['1']);
});
