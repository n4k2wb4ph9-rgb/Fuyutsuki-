import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPersonProfilePath,
  categorizeActorFilmography,
  isAniListPlaceholderImage,
  mergeDetailCastAndCrew,
  normalizeStaffRoleLabel,
  type ActorFilmographyItem,
} from './castFilmography';

test('isAniListPlaceholderImage detects AniList default avatars while preserving real photos', () => {
  assert.equal(isAniListPlaceholderImage(undefined), true);
  assert.equal(
    isAniListPlaceholderImage('https://s4.anilist.co/file/anilistcdn/staff/large/default.jpg'),
    true
  );
  assert.equal(
    isAniListPlaceholderImage('https://s4.anilist.co/file/anilistcdn/staff/large/n95672-T33YV7yCDKnL.png'),
    false
  );
});

test('buildPersonProfilePath routes by staffId when present and falls back to name lookup', () => {
  assert.equal(
    buildPersonProfilePath({ staffId: 95732, name: 'Bryce Papenbrook' }),
    '/person/95732?name=Bryce%20Papenbrook'
  );
  assert.equal(
    buildPersonProfilePath({ name: 'Yasuko Kobayashi' }),
    '/person/lookup?name=Yasuko%20Kobayashi'
  );
});

test('mergeDetailCastAndCrew deduplicates staff and clears placeholder images', () => {
  const merged = mergeDetailCastAndCrew(
    [
      {
        id: 'cast-1',
        staffId: 95672,
        initials: 'YK',
        name: 'Yuuki Kaji',
        character: 'Eren Yeager',
        roleType: 'CAST',
        imageUrl: 'https://s4.anilist.co/file/anilistcdn/staff/large/n95672.png',
      },
    ],
    [
      {
        id: 'crew-1',
        staffId: 102071,
        initials: 'YK',
        name: 'Yasuko Kobayashi',
        character: normalizeStaffRoleLabel('Series Composition'),
        roleType: 'CREW',
        imageUrl: 'https://s4.anilist.co/file/anilistcdn/staff/large/default.jpg',
      },
      {
        id: 'crew-dup',
        staffId: 102071,
        initials: 'YK',
        name: 'Yasuko Kobayashi',
        character: 'Writer',
        roleType: 'CREW',
      },
    ]
  );

  assert.equal(merged.length, 2);
  assert.equal(merged[0].roleType, 'CAST');
  assert.equal(merged[1].character, 'Writer');
  assert.equal(merged[1].imageUrl, undefined);
});

test('categorizeActorFilmography separates Shows, Kids & Family, and Movies cleanly', () => {
  const works: ActorFilmographyItem[] = [
    {
      id: '16498',
      title: 'Attack on Titan',
      subtitle: 'Action',
      format: 'TV',
      genres: ['Action', 'Drama', 'Fantasy', 'Mystery'],
      posterUrl: 'https://example.com/aot.jpg',
    },
    {
      id: '11757',
      title: 'Sword Art Online',
      subtitle: 'Adventure',
      format: 'TV',
      genres: ['Action', 'Adventure', 'Fantasy', 'Romance'],
      posterUrl: 'https://example.com/sao.jpg',
    },
    {
      id: '129666',
      title: 'Tropical-Rouge! Precure',
      subtitle: 'Mahou Shoujo',
      format: 'TV',
      genres: ['Action', 'Comedy', 'Fantasy', 'Mahou Shoujo'],
      posterUrl: 'https://example.com/precure.jpg',
    },
    {
      id: '140960',
      title: 'SPY x FAMILY',
      subtitle: 'Comedy',
      format: 'TV',
      genres: ['Action', 'Comedy', 'Slice of Life'],
      posterUrl: 'https://example.com/spyxfamily.jpg',
    },
    {
      id: '21519',
      title: 'Your Name.',
      subtitle: 'Drama',
      format: 'MOVIE',
      genres: ['Drama', 'Romance', 'Supernatural'],
      posterUrl: 'https://example.com/kimi.jpg',
    },
  ];

  const categories = categorizeActorFilmography(works);
  assert.deepEqual(
    categories.map((c) => c.title),
    ['Shows', 'Kids & Family', 'Movies']
  );
  assert.equal(categories[0].items.length, 4);
  const kidsIds = categories[1].items.map((w) => w.id);
  assert.equal(kidsIds.includes('16498'), false);
  assert.equal(kidsIds.includes('11757'), false);
  assert.equal(kidsIds.includes('129666'), true);
  assert.equal(kidsIds.includes('140960'), true);
  assert.equal(categories[2].items[0].id, '21519');
});
