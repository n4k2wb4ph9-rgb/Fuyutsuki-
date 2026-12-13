import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AnimeEntry } from '../data/mockData';
import {
  buildFullTopAnimeList,
  buildPlaylistDetailCollections,
  computePlaylistTracklistSummary,
  resolvePlaylistDefinition,
} from './profileDetailData';

const makeAnime = (id: string, title: string, studio = 'Madhouse', eps = 12): AnimeEntry => ({
  id,
  title,
  genre: 'Action',
  genres: ['Action', 'Fantasy'],
  categoryLabel: 'TV Show • Action',
  releaseYear: '2025',
  mediaFormat: 'TV',
  totalEpisodes: eps,
  averageScore: 88,
  rating: 'TV-14',
  studio,
  regionOfOrigin: 'Japan',
  badges: ['HD', 'SUB'],
  synopsis: 'Test anime.',
  posterUrl: `https://example.com/${id}.jpg`,
  artTheme: {
    from: '#000',
    via: '#111',
    to: '#222',
    accent: '#0A84FF',
    motif: 'aurora',
  },
  seasons: [],
});

describe('profileDetailData pure helpers', () => {
  it('resolves known playlists and formats unknown playlist slugs cleanly', () => {
    const essentials = resolvePlaylistDefinition('essentials');
    assert.equal(essentials.title, 'My Essentials');

    const custom = resolvePlaylistDefinition('late-night-mecha');
    assert.equal(custom.title, 'Late Night Mecha');
    assert.ok(custom.editorialNotes.length > 0);
  });

  it('computes accurate total show and episode summary counts', () => {
    const tracks = [
      makeAnime('1', 'Frieren', 'Madhouse', 28),
      makeAnime('2', 'Dandadan', 'Science SARU', 12),
    ];
    const summary = computePlaylistTracklistSummary(tracks);
    assert.equal(summary.showCount, 2);
    assert.equal(summary.episodeCount, 40);
    assert.equal(summary.summaryText, 'Total: 2 Shows, 40 Episodes');
  });

  it('builds playlist detail collections prioritizing local items and grouping studio works', () => {
    const pool = [
      makeAnime('1', 'Frieren', 'Madhouse', 28),
      makeAnime('2', 'Orb', 'Madhouse', 25),
      makeAnime('3', 'Chainsaw Man', 'MAPPA', 12),
      makeAnime('4', 'Jujutsu Kaisen', 'MAPPA', 24),
    ];

    const collections = buildPlaylistDetailCollections({
      playlistId: 'essentials',
      favoriteEntries: [pool[0]],
      watchingEntries: [pool[2]],
      planEntries: [pool[3]],
      catalogPool: pool,
      apiEntries: [],
      catalogMap: Object.fromEntries(pool.map((a) => [a.id, a])),
    });

    assert.equal(collections.tracks[0].id, '1');
    assert.equal(collections.tracks.length, 4);
    assert.ok(collections.featuredFranchises.length > 0);
    assert.ok(collections.recommendations.length > 0);
  });

  it('keeps AniList playlist tracks exact and in the provider order', () => {
    const pool = [
      makeAnime('1', 'Catalog First'),
      makeAnime('2', 'AniList First'),
      makeAnime('3', 'AniList Second'),
    ];
    const collections = buildPlaylistDetailCollections({
      playlistId: 'anilist-custom',
      favoriteEntries: [],
      watchingEntries: [],
      planEntries: [],
      catalogPool: pool,
      apiEntries: [pool[0]],
      catalogMap: Object.fromEntries(pool.map((anime) => [anime.id, anime])),
      primaryTracks: [pool[2], pool[1]],
    });

    assert.deepEqual(collections.tracks.map((anime) => anime.id), ['3', '2']);
  });

  it('does not inject catalog fallbacks into an explicitly empty AniList list', () => {
    const collections = buildPlaylistDetailCollections({
      playlistId: 'anilist-empty-list',
      favoriteEntries: [],
      watchingEntries: [],
      planEntries: [],
      catalogPool: [makeAnime('1', 'Public Catalog Fallback')],
      apiEntries: [makeAnime('2', 'Public API Fallback')],
      catalogMap: {},
      primaryTracks: [],
    });

    assert.deepEqual(collections.tracks, []);
  });

  it('deduplicates and orders Top Anime prioritizing favorites and completed/watching entries', () => {
    const a1 = makeAnime('10', 'Fav Show');
    const a2 = makeAnime('20', 'Watching Show');
    const a3 = makeAnime('30', 'API Top Show');

    const top = buildFullTopAnimeList({
      favoriteIds: ['10'],
      watchStatusMap: { '20': 'watching', '10': 'completed' },
      catalogMap: { '10': a1, '20': a2 },
      trendingAnime: [a2],
      apiTopAnime: [a3, a1],
      limit: 10,
    });

    assert.deepEqual(
      top.map((i) => i.id),
      ['10', '20', '30']
    );
  });
});
