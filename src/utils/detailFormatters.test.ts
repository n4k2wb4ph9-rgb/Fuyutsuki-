import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveAgeRatingLabel,
  deriveCommonSenseCardData,
  deriveExternalRatingMetrics,
  deriveProviderInfo,
  deriveRatingBoxLabel,
  deriveTomatometerCardData,
  formatCondensedSynopsis,
  formatDetailGenreRow,
  splitDetailTitle,
} from './detailFormatters';

test('deriveCommonSenseCardData builds age rating and advisory summary for any anime', () => {
  const drama = deriveCommonSenseCardData({
    rating: 'PG-13',
    genres: ['Drama', 'Romance'],
  });
  assert.equal(drama.ageLabel, '13+');
  assert.ok(drama.advisories.includes('Emotional themes'));
  assert.ok(drama.summary.includes('13+'));

  const fallback = deriveCommonSenseCardData({});
  assert.equal(fallback.ageLabel, '13+');
  assert.ok(fallback.advisories.length >= 2);
});

test('deriveTomatometerCardData returns deterministic review breakdown for any anime', () => {
  const a = deriveTomatometerCardData({ averageScore: 95, id: '20954' });
  const b = deriveTomatometerCardData({ averageScore: 95, id: '20954' });
  assert.deepEqual(a, b);
  assert.equal(a.scorePercent, 95);
  assert.equal(a.fresh + a.rotten, a.reviews);
  assert.ok(Number(a.average) >= 8.0);

  const fallback = deriveTomatometerCardData({ averageScore: null, id: '1' });
  assert.equal(fallback.scorePercent, 84);
  assert.equal(fallback.fresh + fallback.rotten, fallback.reviews);
});

test('deriveAgeRatingLabel and deriveRatingBoxLabel map anime content ratings cleanly', () => {
  assert.equal(deriveAgeRatingLabel('PG-13'), '13+');
  assert.equal(deriveAgeRatingLabel('TV-14'), '14+');
  assert.equal(deriveAgeRatingLabel('R - 17+'), '17+');
  assert.equal(deriveAgeRatingLabel('G'), 'All');
  assert.equal(deriveAgeRatingLabel(undefined), '13+');

  assert.equal(deriveRatingBoxLabel('PG-13'), 'PG-13');
  assert.equal(deriveRatingBoxLabel(''), 'UNRATED');
  assert.equal(deriveRatingBoxLabel(null), 'UNRATED');
});

test('formatDetailGenreRow builds Apple TV Movie/Series · Anime · Genre line', () => {
  assert.equal(
    formatDetailGenreRow('MOVIE', ['Drama', 'Romance']),
    'Movie · Anime · Drama'
  );
  assert.equal(
    formatDetailGenreRow('TV', ['Anime', 'Action', 'Fantasy']),
    'Series · Anime · Action'
  );
  assert.equal(formatDetailGenreRow('TV', []), 'Series · Anime');
});

test('splitDetailTitle separates colon titles, The Movie suffix, and preserves fallback subtitles', () => {
  assert.deepEqual(splitDetailTitle('A Silent Voice: The Movie'), {
    mainTitle: 'A Silent Voice',
    subtitle: 'The Movie',
  });
  assert.deepEqual(splitDetailTitle('A Silent Voice The Movie'), {
    mainTitle: 'A Silent Voice',
    subtitle: 'The Movie',
  });
  assert.deepEqual(splitDetailTitle('A Silent Voice', undefined, 'MOVIE'), {
    mainTitle: 'A Silent Voice',
    subtitle: 'The Movie',
  });
  assert.deepEqual(splitDetailTitle('Solo Leveling', undefined, 'TV'), {
    mainTitle: 'Solo Leveling',
    subtitle: undefined,
  });
});

test('formatCondensedSynopsis truncates cleanly at word boundary', () => {
  const short = formatCondensedSynopsis('Short synopsis.', 96);
  assert.equal(short.isTruncated, false);
  assert.equal(short.preview, 'Short synopsis.');

  const long = formatCondensedSynopsis(
    'Shoya Ishida, who is afraid of being bored, is curious about Shoko Nishimiya, a new transfer student who has impaired hearing.',
    78
  );
  assert.equal(long.isTruncated, true);
  assert.ok(long.preview.length <= 78);
  assert.ok(!long.preview.endsWith(','));
});

test('deriveProviderInfo identifies Crunchyroll, Netflix, and falls back gracefully', () => {
  const crunchy = deriveProviderInfo([
    { site: 'Official Site', url: 'https://koenokatachi-movie.com' },
    { site: 'Crunchyroll', url: 'https://www.crunchyroll.com/watch/G649' },
  ]);
  assert.equal(crunchy.brandKey, 'crunchyroll');
  assert.equal(crunchy.name, 'Crunchyroll');
  assert.equal(crunchy.url, 'https://www.crunchyroll.com/watch/G649');

  const netflix = deriveProviderInfo([
    { site: 'Netflix', url: 'https://www.netflix.com/title/80223226' },
  ]);
  assert.equal(netflix.brandKey, 'netflix');
  assert.equal(netflix.name, 'Netflix');

  const fallback = deriveProviderInfo([], 'Kyoto Animation');
  assert.equal(fallback.brandKey, 'crunchyroll');
  assert.equal(fallback.name, 'Kyoto Animation');
});

test('deriveExternalRatingMetrics returns deterministic IMDb, TMDB, Rotten Tomatoes, MAL, and Popcornmeter scores', () => {
  const first = deriveExternalRatingMetrics({ averageScore: 86, id: '154587' });
  const second = deriveExternalRatingMetrics({ averageScore: 86, id: '154587' });
  assert.deepEqual(first, second);
  assert.match(first.imdb, /^\d\.\d$/);
  assert.match(first.mal, /^\d\.\d$/);
  assert.ok(first.tmdb >= 52 && first.tmdb <= 98);
  assert.ok(first.rottenTomatoes >= 50 && first.rottenTomatoes <= 100);
  assert.ok(first.popcornmeter >= 55 && first.popcornmeter <= 99);

  const fallback = deriveExternalRatingMetrics({ averageScore: null, id: undefined });
  assert.match(fallback.imdb, /^\d\.\d$/);
  assert.ok(fallback.tmdb >= 52);
});

test('buildAmbientBackdropGradient fades to solid black by default and keeps ambient tint when fullPage is enabled', async () => {
  const { buildAmbientBackdropGradient } = await import('./detailFormatters');
  const defaultGrad = buildAmbientBackdropGradient(false);
  const fullPageGrad = buildAmbientBackdropGradient(true);
  assert.ok(defaultGrad.includes('#000000 100%'));
  assert.ok(!fullPageGrad.includes('#000000 100%'));
  assert.ok(fullPageGrad.includes('rgba(0, 0, 0, 0.54) 100%'));
});
