import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampProgress,
  deriveContentAdvisories,
  deriveRatingsFromScore,
  extractAniZipLogoAndSubtitle,
  extractExternalSiteLinks,
  extractFanartLogoUrl,
  filterAnimeCatalog,
  filterHeroBannerItems,
  formatAniListFormat,
  formatAniListSource,
  formatAniListStatus,
  formatAppleInformationRuntime,
  formatEpisodeMeta,
  formatRuntimeLabel,
  formatSeasonYear,
  getNextHeroIndex,
  parseAniListToTvdbCsv,
  splitTitleAndSubtitle,
  stripHtmlTags,
  toggleLibraryId,
  type SearchableAnime,
} from './catalog';

const SAMPLE_CATALOG: SearchableAnime[] = [
  {
    id: 'solo-leveling',
    title: 'Solo Leveling',
    genre: 'Action',
    genres: ['Anime', 'Action', 'Dark Fantasy'],
    studio: 'A-1 Pictures',
    castNames: ['Taito Ban', 'Genta Nakamura', 'Haruna Mikawa'],
    releaseYear: '2024',
  },
  {
    id: 'kaiju-no-8',
    title: 'Kaiju No. 8',
    genre: 'Sci-Fi',
    genres: ['Anime', 'Sci-Fi', 'Action'],
    studio: 'Production I.G',
    castNames: ['Masaya Fukunishi', 'Asami Seto'],
    releaseYear: '2024',
  },
  {
    id: 'frieren',
    title: "Frieren: Beyond Journey's End",
    genre: 'Fantasy',
    genres: ['Anime', 'Fantasy', 'Adventure'],
    studio: 'Madhouse',
    castNames: ['Atsumi Tanezaki', 'Kana Ichinose'],
    releaseYear: '2023',
  },
];

test('filterAnimeCatalog matches query across title, studio, and cast', () => {
  assert.equal(filterAnimeCatalog(SAMPLE_CATALOG, 'solo').length, 1);
  assert.equal(filterAnimeCatalog(SAMPLE_CATALOG, 'madhouse')[0]?.id, 'frieren');
  assert.equal(filterAnimeCatalog(SAMPLE_CATALOG, 'Taito Ban')[0]?.id, 'solo-leveling');
});

test('filterAnimeCatalog filters by genre combined with query', () => {
  assert.equal(filterAnimeCatalog(SAMPLE_CATALOG, '', 'Action').length, 2);
  assert.equal(filterAnimeCatalog(SAMPLE_CATALOG, 'Kaiju', 'Action').length, 1);
  assert.equal(filterAnimeCatalog(SAMPLE_CATALOG, 'Kaiju', 'Fantasy').length, 0);
});

test('toggleLibraryId adds and removes IDs cleanly', () => {
  const added = toggleLibraryId(['kaiju-no-8'], 'solo-leveling');
  assert.deepEqual(added, ['solo-leveling', 'kaiju-no-8']);

  const removed = toggleLibraryId(added, 'solo-leveling');
  assert.deepEqual(removed, ['kaiju-no-8']);
});

test('formatEpisodeMeta produces Apple TV format string', () => {
  assert.equal(formatEpisodeMeta(1, 13, 1), 'S1, E13 • 1m');
  assert.equal(formatEpisodeMeta(2, 4, 22), 'S2, E4 • 22m');
});

test('getNextHeroIndex wraps forward and backward', () => {
  assert.equal(getNextHeroIndex(0, 4, 'next'), 1);
  assert.equal(getNextHeroIndex(3, 4, 'next'), 0);
  assert.equal(getNextHeroIndex(0, 4, 'prev'), 3);
  assert.equal(getNextHeroIndex(0, 0, 'next'), 0);
});

test('filterHeroBannerItems excludes items without bannerImage and respects limit', () => {
  const sample = [
    { id: '1', bannerImage: 'https://img/1.jpg' },
    { id: '2', bannerImage: null },
    { id: '3', bannerImage: '   ' },
    { id: '4', bannerImage: 'https://img/4.jpg' },
    { id: '5', bannerImage: 'https://img/5.jpg' },
  ];
  assert.deepEqual(
    filterHeroBannerItems(sample, 2).map((x) => x.id),
    ['1', '4']
  );
  assert.equal(filterHeroBannerItems(sample, 5).length, 3);
});

test('clampProgress keeps values in [0, 100]', () => {
  assert.equal(clampProgress(-10), 0);
  assert.equal(clampProgress(64.6), 65);
  assert.equal(clampProgress(150), 100);
  assert.equal(clampProgress(Number.NaN), 0);
});

test('stripHtmlTags removes HTML tags and decodes common entities', () => {
  assert.equal(
    stripHtmlTags('An <b>epic</b> tale.<br><br>Watch &amp; enjoy &quot;now&quot;.'),
    'An epic tale. Watch & enjoy "now".'
  );
  assert.equal(stripHtmlTags(null), '');
});

test('deriveRatingsFromScore produces MAL, IMDb, Rotten Tomatoes, and Metacritic ratings', () => {
  assert.deepEqual(deriveRatingsFromScore(85), {
    mal: 85,
    imdb: '8.5',
    rottenTomatoes: 91,
    metacritic: 88,
  });
  assert.deepEqual(deriveRatingsFromScore(null), {
    mal: 82,
    imdb: '8.2',
    rottenTomatoes: 88,
    metacritic: 85,
  });
});

test('splitTitleAndSubtitle splits colon subtitles and preserves fallback', () => {
  assert.deepEqual(
    splitTitleAndSubtitle('Violet Evergarden: Eternity and the Auto Memory Doll'),
    {
      mainTitle: 'Violet Evergarden',
      subtitle: 'Eternity and the Auto Memory Doll',
    }
  );
  assert.deepEqual(splitTitleAndSubtitle('Fool Night', 'Shaft'), {
    mainTitle: 'Fool Night',
    subtitle: 'Shaft',
  });
});

test('formatRuntimeLabel formats minutes into hours and minutes', () => {
  assert.equal(formatRuntimeLabel(90), '1h 30m');
  assert.equal(formatRuntimeLabel('108m'), '1h 48m');
  assert.equal(formatRuntimeLabel('24m'), '24m');
  assert.equal(formatRuntimeLabel(null), '24m');
});

test('formatAppleInformationRuntime formats long-form Apple TV runtimes', () => {
  assert.equal(formatAppleInformationRuntime(116), '1 hr 56 min');
  assert.equal(formatAppleInformationRuntime('107m'), '1 hr 47 min');
  assert.equal(formatAppleInformationRuntime('1h 56m'), '1 hr 56 min');
  assert.equal(formatAppleInformationRuntime(120), '2 hr');
  assert.equal(formatAppleInformationRuntime('24m'), '24 min');
  assert.equal(formatAppleInformationRuntime(null), '24 min');
});

test('extractAniZipLogoAndSubtitle handles direct logo, Clearlogo array, and empty fallback', () => {
  assert.deepEqual(
    extractAniZipLogoAndSubtitle({
      logo: 'https://example.com/logo.png',
      titles: { ja: '君の名は。' },
    }),
    {
      logoUrl: 'https://example.com/logo.png',
      japaneseTitle: '君の名は。',
    }
  );

  assert.deepEqual(
    extractAniZipLogoAndSubtitle({
      images: [
        { coverType: 'Banner', url: 'https://example.com/banner.jpg' },
        { coverType: 'Clearlogo', url: 'https://example.com/clearlogo.png' },
      ],
      titles: { ja: '俺だけレベルアップな件' },
    }),
    {
      logoUrl: 'https://example.com/clearlogo.png',
      japaneseTitle: '俺だけレベルアップな件',
    }
  );

  assert.deepEqual(extractAniZipLogoAndSubtitle({ images: [] }), {
    logoUrl: '',
    japaneseTitle: undefined,
  });
  assert.deepEqual(extractAniZipLogoAndSubtitle(null), { logoUrl: '' });
});

test('parseAniListToTvdbCsv parses semicolon noggl mapping rows and comma fallback rows', () => {
  const sampleCsv = [
    '"""Bungaku Shoujo"" Movie";6408;{\'tv\': 96737};1',
    'Black Clover: Mahou Tei no Ken;131680;{\'movie\': [812225]};1',
    'anilist_id,tvdb_id',
    '97940,331753',
  ].join('\n');

  const parsed = parseAniListToTvdbCsv(sampleCsv);
  assert.deepEqual(parsed['6408'], { tvdbId: '96737' });
  assert.deepEqual(parsed['131680'], { movieId: '812225' });
  assert.deepEqual(parsed['97940'], { tvdbId: '331753' });
});

test('extractFanartLogoUrl prioritizes clearlogo then falls back to hdtvlogo', () => {
  assert.equal(
    extractFanartLogoUrl({
      clearlogo: [{ url: 'https://assets.fanart.tv/clear.png' }],
      hdtvlogo: [{ url: 'https://assets.fanart.tv/hd.png' }],
    }),
    'https://assets.fanart.tv/clear.png'
  );

  assert.equal(
    extractFanartLogoUrl({
      clearlogo: [],
      hdtvlogo: [{ url: 'https://assets.fanart.tv/hd.png' }],
    }),
    'https://assets.fanart.tv/hd.png'
  );

  assert.equal(extractFanartLogoUrl({}), '');
  assert.equal(extractFanartLogoUrl(null), '');
});

test('DetailPage metadata formatters handle season, source, status, format, advisories, and links', () => {
  assert.equal(formatSeasonYear('FALL', 2026), 'Fall 2026');
  assert.equal(formatSeasonYear(null, '2024'), '2024');
  assert.equal(formatAniListSource('LIGHT_NOVEL'), 'Light Novel');
  assert.equal(formatAniListSource('MANGA'), 'Manga');
  assert.equal(formatAniListStatus('RELEASING'), 'Airing');
  assert.equal(formatAniListStatus('FINISHED'), 'Finished');
  assert.equal(formatAniListFormat('MOVIE'), 'Movie');
  assert.equal(formatAniListFormat('TV'), 'TV');
  assert.equal(
    deriveContentAdvisories(['Drama', 'Psychological', 'Thriller']),
    'Violence, Language, Threat'
  );
  assert.deepEqual(
    extractExternalSiteLinks([
      { site: 'Official Site', url: 'https://foolnight.jp' },
      { site: 'Twitter', url: 'https://x.com/foolnight_anime' },
    ]),
    {
      officialUrl: 'https://foolnight.jp',
      twitterHandle: '@foolnight_anime',
      twitterUrl: 'https://x.com/foolnight_anime',
    }
  );
});

import {
  applyCommentFormatting,
  filterAndSortBrowseAnime,
  filterForumThreads,
  formatContinueWatchingMeta,
  formatRelativeTime,
  formatResumeClock,
  formatScheduleCountdown,
  getContinueWatchingItems,
  getSavedResumeTime,
  getScheduleDayKey,
  normalizeWatchHistoryList,
  parseCommentTokens,
  pickRandomCatalogId,
  removeWatchHistoryEntry,
  setAnimeWatchStatus,
  upsertWatchHistory,
  type ForumThreadRecord,
} from './catalog';

test('setAnimeWatchStatus updates and clears statuses cleanly', () => {
  const s1 = setAnimeWatchStatus({}, 'solo-leveling', 'watching');
  assert.equal(s1['solo-leveling'], 'watching');
  const s2 = setAnimeWatchStatus(s1, 'solo-leveling', 'completed');
  assert.equal(s2['solo-leveling'], 'completed');
  const s3 = setAnimeWatchStatus(s2, 'solo-leveling', null);
  assert.equal(s3['solo-leveling'], undefined);
});

test('upsertWatchHistory, Continue Watching deduplication, resume time, and normalization work accurately', () => {
  const h1 = upsertWatchHistory([], {
    animeId: 'solo-leveling',
    season: 1,
    episode: 1,
    episodeNumber: 1,
    episodeTitle: "I'm Used to It",
    currentTime: 48,
    duration: 1440,
    progress: 3,
    watchedAt: 1000,
    title: 'Solo Leveling',
  });
  assert.equal(h1[0].episode, 1);
  assert.equal(h1[0].currentTime, 48);

  const h2 = upsertWatchHistory(h1, {
    animeId: 'solo-leveling',
    season: 1,
    episodeNumber: 1,
    episodeTitle: "I'm Used to It",
    currentTime: 132,
    duration: 1440,
    progress: 9,
    watchedAt: 2000,
  });
  assert.equal(h2.length, 1);
  assert.equal(h2[0].currentTime, 132);
  assert.equal(h2[0].progress, 9);
  assert.equal(h2[0].title, 'Solo Leveling');

  const h3 = upsertWatchHistory(h2, {
    animeId: 'solo-leveling',
    season: 1,
    episode: 2,
    episodeNumber: 2,
    episodeTitle: 'If I Had One More Chance',
    currentTime: 215,
    duration: 1440,
    progress: 15,
    watchedAt: 3000,
  });
  const cw = getContinueWatchingItems(h3, 10);
  assert.equal(cw.length, 1);
  assert.equal(cw[0].episodeNumber, 2);
  assert.equal(cw[0].currentTime, 215);
  assert.equal(getSavedResumeTime(h3, 'solo-leveling', 1, 2), 215);
  assert.equal(formatResumeClock(215), '3:35');
  assert.equal(
    formatContinueWatchingMeta(cw[0]),
    'S1, E2 • Left at 3:35 (21m left)'
  );

  // Supports minimal { animeId, episode, currentTime } localStorage payloads
  const minimal = normalizeWatchHistoryList([
    { animeId: 'frieren', episode: 4, currentTime: 95.4 },
  ]);
  assert.equal(minimal.length, 1);
  assert.equal(minimal[0].episodeNumber, 4);
  assert.equal(minimal[0].currentTime, 95.4);

  const removed = removeWatchHistoryEntry(h3, 'solo-leveling', 1, 1);
  assert.equal(removed.length, 1);
});

test('filterAndSortBrowseAnime supports format, status, genre, query, and score sorting', () => {
  const items = [
    { ...SAMPLE_CATALOG[0], rawFormat: 'TV', status: 'FINISHED', averageScore: 87 },
    { ...SAMPLE_CATALOG[1], rawFormat: 'TV', status: 'RELEASING', averageScore: 81 },
    { ...SAMPLE_CATALOG[2], rawFormat: 'MOVIE', status: 'FINISHED', averageScore: 93 },
  ];
  const tvOnly = filterAndSortBrowseAnime(items, { format: 'TV', sort: 'SCORE' });
  assert.deepEqual(
    tvOnly.map((x) => x.id),
    ['solo-leveling', 'kaiju-no-8']
  );
  const releasingOnly = filterAndSortBrowseAnime(items, { status: 'RELEASING' });
  assert.deepEqual(
    releasingOnly.map((x) => x.id),
    ['kaiju-no-8']
  );
});

test('schedule countdown and day grouping classify aired vs upcoming episodes', () => {
  const baseNowSec = 1_700_000_000;
  assert.deepEqual(formatScheduleCountdown(baseNowSec - 120, baseNowSec), {
    isAired: true,
    label: 'Aired',
  });
  assert.deepEqual(formatScheduleCountdown(baseNowSec + 5 * 3600 + 30 * 60, baseNowSec), {
    isAired: false,
    label: 'in 5h 30m',
  });

  const nowMs = new Date(2026, 4, 10, 12, 0, 0).getTime();
  const todaySec = Math.floor(new Date(2026, 4, 10, 18, 0, 0).getTime() / 1000);
  const tomorrowSec = Math.floor(new Date(2026, 4, 11, 9, 0, 0).getTime() / 1000);
  assert.equal(getScheduleDayKey(todaySec, nowMs), 'Today');
  assert.equal(getScheduleDayKey(tomorrowSec, nowMs), 'Tomorrow');
});

test('filterForumThreads filters by category, search query, subscribed IDs, and sorts by new/recent', () => {
  const threads: ForumThreadRecord[] = [
    {
      id: 't1',
      title: 'Feature Requests',
      body: 'Describe requests here',
      category: 'Site Feedback',
      author: 'nanu',
      createdAt: 100,
      lastActivityAt: 500,
      pinned: true,
      views: 21,
      replies: [],
    },
    {
      id: 't2',
      title: 'Episode 1 Discussion',
      body: 'Loved the animation',
      category: 'Anime',
      author: 'eterneal',
      createdAt: 400,
      lastActivityAt: 400,
      views: 15,
      replies: [],
    },
  ];
  assert.equal(
    filterForumThreads(threads, { category: 'Anime' }).map((t) => t.id)[0],
    't2'
  );
  assert.equal(
    filterForumThreads(threads, { filter: 'subscribed', subscribedIds: ['t1'] }).length,
    1
  );
  assert.deepEqual(
    filterForumThreads(threads, { filter: 'new' }).map((t) => t.id),
    ['t2', 't1']
  );
});

test('applyCommentFormatting wraps selection and parseCommentTokens extracts spoilers safely', () => {
  const formatted = applyCommentFormatting('Great scene', 6, 11, 'spoiler');
  assert.equal(formatted.nextValue, 'Great ||scene||');
  const tokens = parseCommentTokens('Watch out: ||Darth spoiler|| **wow** `code`');
  assert.deepEqual(tokens, [
    { type: 'text', content: 'Watch out: ' },
    { type: 'spoiler', content: 'Darth spoiler' },
    { type: 'text', content: ' ' },
    { type: 'bold', content: 'wow' },
    { type: 'text', content: ' ' },
    { type: 'code', content: 'code' },
  ]);
});

test('pickRandomCatalogId avoids excluded item and formatRelativeTime renders readable labels', () => {
  const picked = pickRandomCatalogId([{ id: 'a' }, { id: 'b' }], 'a', () => 0);
  assert.equal(picked, 'b');
  assert.equal(formatRelativeTime(10_000, 30_000), 'just now');
  assert.equal(formatRelativeTime(0, 15 * 60_000), '15m ago');
  assert.equal(formatRelativeTime(0, 3 * 3600_000), '3h ago');
});

