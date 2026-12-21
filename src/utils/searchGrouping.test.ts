import test from 'node:test';
import assert from 'node:assert/strict';
import { createFallbackAnimeEntry, type AnimeEntry } from '../types/anime';
import {
  extractBaseSeriesTitle,
  groupSequelsForSearch,
  isSequelTitle,
} from './searchGrouping';

function makeAnime(overrides: Partial<AnimeEntry> & { id: string; title: string }): AnimeEntry {
  const base = createFallbackAnimeEntry(overrides.id);
  return {
    ...base,
    ...overrides,
  };
}

test('isSequelTitle detects Season 2, 2nd Season, After Story, Part 2, and Final Season', () => {
  assert.equal(isSequelTitle('Clannad: After Story'), true);
  assert.equal(isSequelTitle('Jujutsu Kaisen Season 2'), true);
  assert.equal(isSequelTitle('Haikyu!! 2nd Season'), true);
  assert.equal(isSequelTitle('Spy x Family Part 2'), true);
  assert.equal(isSequelTitle('Attack on Titan Final Season'), true);
  assert.equal(isSequelTitle('Clannad'), false);
  assert.equal(isSequelTitle('Frieren: Beyond Journey’s End'), false);
});

test('extractBaseSeriesTitle normalizes sequel suffixes back to base franchise title', () => {
  assert.equal(extractBaseSeriesTitle('Clannad: After Story'), 'clannad');
  assert.equal(extractBaseSeriesTitle('Jujutsu Kaisen Season 2'), 'jujutsu kaisen');
  assert.equal(extractBaseSeriesTitle('Haikyu!! 2nd Season'), 'haikyu!!');
  assert.equal(extractBaseSeriesTitle('Mob Psycho 100 II'), 'mob psycho 100');
});

test('groupSequelsForSearch groups Clannad: After Story under Clannad using AniList relations', () => {
  const clannad = makeAnime({
    id: '2167',
    title: 'Clannad',
    releaseYear: '2007',
    posterUrl: 'https://example.com/clannad-poster.jpg',
    bannerImage: 'https://example.com/clannad-banner.jpg',
    relatedItems: [
      {
        id: '4181',
        title: 'Clannad: After Story',
        relationType: 'SEQUEL',
        format: 'TV',
      },
      {
        id: '1723',
        title: 'Clannad: The Motion Picture',
        relationType: 'SEQUEL',
        format: 'MOVIE',
      },
      {
        id: '4182',
        title: 'Clannad OVA',
        relationType: 'SIDE_STORY',
        format: 'OVA',
      },
    ],
  });

  const afterStory = makeAnime({
    id: '4181',
    title: 'Clannad: After Story',
    releaseYear: '2008',
    posterUrl: 'https://example.com/after-story-poster.jpg',
    bannerImage: 'https://example.com/after-story-banner.jpg',
    relatedItems: [
      {
        id: '2167',
        title: 'Clannad',
        relationType: 'PREQUEL',
        format: 'TV',
      },
    ],
  });

  const movie = makeAnime({
    id: '1723',
    title: 'Clannad: The Motion Picture',
    mediaFormat: 'MOVIE',
    releaseYear: '2007',
    relatedItems: [
      {
        id: '2167',
        title: 'Clannad',
        relationType: 'ALTERNATIVE',
        format: 'TV',
      },
    ],
  });

  const ova = makeAnime({
    id: '4182',
    title: 'Clannad OVA',
    rawFormat: 'OVA',
    releaseYear: '2008',
  });

  const grouped = groupSequelsForSearch([clannad, afterStory, movie, ova]);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].id, '2167');
  assert.equal(grouped[0].seasons.length, 3);
  assert.deepEqual(grouped[0].seasons.map((season) => season.seasonNumber), [1, 2, 0]);
  assert.equal(grouped[0].seasons[2].isSpecials, true);
  assert.equal(grouped[0].seasons[2].id, '4182');
  assert.equal(grouped[0].seasons[1].animeId, '4181');
  assert.equal(grouped[0].seasons[1].title, 'Clannad: After Story');
  assert.equal(grouped[0].seasons[1].posterUrl, 'https://example.com/after-story-poster.jpg');
  assert.equal(grouped[0].seasons[1].heroImageUrl, 'https://example.com/after-story-banner.jpg');
  assert.equal(grouped[1].id, '1723');
});

test('groupSequelsForSearch falls back to string matching when relations are absent', () => {
  const s1 = makeAnime({ id: '1', title: 'Mob Psycho 100', releaseYear: '2016' });
  const s2 = makeAnime({ id: '2', title: 'Mob Psycho 100 II', releaseYear: '2019' });
  const s3 = makeAnime({ id: '3', title: 'K-On! 2nd Season', releaseYear: '2010' });
  const orphanS2 = makeAnime({ id: '4', title: 'Solo Leveling Season 2', releaseYear: '2025' });

  const grouped = groupSequelsForSearch([s1, s2, s3, orphanS2]);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].id, '1');
  assert.equal(grouped[0].seasons.length, 2);
  assert.equal(grouped[0].seasons[1].title, 'Mob Psycho 100 II');
});
