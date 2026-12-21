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
  assert.equal(fallback.ageLabel, 'NR');
  assert.ok(fallback.advisories.length >= 2);
});

test('deriveTomatometerCardData uses only an actual Rotten Tomatoes score and otherwise stays neutral', () => {
  assert.deepEqual(deriveTomatometerCardData({ rottenTomatoes: '91%' }), {
    scorePercent: '91%', reviews: '—', fresh: '—', rotten: '—', average: '—',
  });
  assert.deepEqual(deriveTomatometerCardData({}), {
    scorePercent: '—', reviews: '—', fresh: '—', rotten: '—', average: '—',
  });
});

test('deriveAgeRatingLabel and deriveRatingBoxLabel map anime content ratings cleanly', () => {
  assert.equal(deriveAgeRatingLabel('PG-13'), '13+');
  assert.equal(deriveAgeRatingLabel('TV-14'), '14+');
  assert.equal(deriveAgeRatingLabel('R - 17+'), '17+');
  assert.equal(deriveAgeRatingLabel('G'), 'All');
  assert.equal(deriveAgeRatingLabel(undefined), 'NR');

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

test('deriveExternalRatingMetrics omits missing scores without dashes and computes MAL/AniList from averageScore', async () => {
  const { buildExternalAnimeUrls, formatPlayButtonLabel, parseJikanScore } = await import('./detailFormatters');

  const fullMetrics = deriveExternalRatingMetrics({
    ratings: { imdb: '8.1', mal: '8.5', rottenTomatoes: '92%', popcornmeter: '88%' },
    tmdbVoteAverage: 8.3,
    averageScore: 86,
  });
  assert.deepEqual(fullMetrics, {
    imdb: '8.1',
    tmdb: '8.3/10',
    rottenTomatoes: '92%',
    popcornmeter: '88%',
    mal: '8.5',
    anilist: '86%',
  });

  const malFallback = deriveExternalRatingMetrics({
    ratings: { imdb: '—', popcornmeter: '3.5' },
    averageScore: 77,
  });
  assert.deepEqual(malFallback, {
    imdb: undefined,
    tmdb: undefined,
    rottenTomatoes: undefined,
    popcornmeter: '3.5',
    mal: '7.7',
    anilist: '77%',
  });

  assert.deepEqual(deriveExternalRatingMetrics({}), {
    imdb: undefined,
    tmdb: undefined,
    rottenTomatoes: undefined,
    popcornmeter: undefined,
    mal: undefined,
    anilist: undefined,
  });

  assert.deepEqual(buildExternalAnimeUrls({ malId: 17895, anilistId: 17895 }), {
    malUrl: 'https://myanimelist.net/anime/17895',
    anilistUrl: 'https://anilist.co/anime/17895',
  });
  assert.deepEqual(buildExternalAnimeUrls({ malId: 0, anilistId: null }), {
    malUrl: undefined,
    anilistUrl: undefined,
  });

  assert.equal(formatPlayButtonLabel('MOVIE', 1, 1), 'Play');
  assert.equal(formatPlayButtonLabel('TV', 2, 1), 'Play S2 E1');
  assert.equal(formatPlayButtonLabel('TV', 0, 1), 'Play S1 E1');
  assert.equal(formatPlayButtonLabel('TV', 0, 1, true), 'Play S0 E1');

  assert.equal(parseJikanScore({ data: { score: 7.74 } }), '7.74');
  assert.equal(parseJikanScore({ data: { score: 7.7 } }), '7.7');
  assert.equal(parseJikanScore({ data: { score: null } }), null);
});

test('buildAmbientBackdropGradient fades to solid black by default and keeps ambient tint when fullPage is enabled', async () => {
  const { buildAmbientBackdropGradient } = await import('./detailFormatters');
  const defaultGrad = buildAmbientBackdropGradient(false);
  const fullPageGrad = buildAmbientBackdropGradient(true);
  assert.ok(defaultGrad.includes('#000000 100%'));
  assert.ok(!fullPageGrad.includes('#000000 100%'));
  assert.ok(fullPageGrad.includes('rgba(0, 0, 0, 0.54) 100%'));
});
