import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatAniListFormatStatLabel,
  formatAniListStatusStatLabel,
  formatCountryName,
  formatMinutesToDaysHours,
  mapRawAniListUserToFullStats,
  normalizeBioMetadata,
  normalizeScoreBuckets,
} from './anilistStats';
import { buildFontStack, buildGoogleFontStylesheetUrl } from './fontLoader';

describe('fontLoader helpers', () => {
  it('builds Google Fonts stylesheet URL and font stack safely', () => {
    assert.equal(buildGoogleFontStylesheetUrl(''), '');
    assert.equal(
      buildGoogleFontStylesheetUrl('Bebas Neue'),
      'https://fonts.googleapis.com/css2?family=Bebas+Neue:wght@400;500;600;700;800;900&display=swap'
    );
    assert.equal(
      buildFontStack('"Playfair Display"'),
      '"Playfair Display", -apple-system, BlinkMacSystemFont, system-ui, sans-serif'
    );
    assert.equal(buildFontStack(''), undefined);
  });
});

describe('anilistStats formatters and mappers', () => {
  it('formats minutes into days and hours cleanly', () => {
    const res = formatMinutesToDaysHours(355200);
    assert.equal(res.days, 246);
    assert.equal(res.hours, 16);
    assert.equal(res.daysDecimal, '246.7');
    assert.equal(res.compactLabel, '246d 16h');

    const short = formatMinutesToDaysHours(95);
    assert.equal(short.compactLabel, '1h 35m');
  });

  it('normalizes 10-point score buckets from AniList statistics', () => {
    const buckets = normalizeScoreBuckets([
      { score: 90, count: 42, meanScore: 90, minutesWatched: 12000 },
      { score: 85, count: 8, meanScore: 85, minutesWatched: 2400 },
      { score: 100, count: 15, meanScore: 100, minutesWatched: 4500 },
    ]);

    assert.equal(buckets.length, 10);
    assert.equal(buckets[0].bucketLabel, '1/10');
    assert.equal(buckets[0].count, 0);
    assert.equal(buckets[8].bucketLabel, '9/10');
    assert.equal(buckets[8].count, 50);
    assert.equal(buckets[9].bucketLabel, '10/10');
    assert.equal(buckets[9].count, 15);
  });

  it('maps complete AniList User.statistics response into dashboard structures', () => {
    const mapped = mapRawAniListUserToFullStats({
      id: 777,
      name: 'FrierenFan',
      about: 'Loves <b>fantasy</b> roadtrips.',
      createdAt: 1700000000,
      statistics: {
        anime: {
          count: 142,
          meanScore: 81.64,
          standardDeviation: 12.345,
          minutesWatched: 68400,
          episodesWatched: 2850,
          genres: [
            { genre: 'Fantasy', count: 58, meanScore: 85.2, minutesWatched: 24000 },
            { genre: 'Drama', count: 44, meanScore: 83.1, minutesWatched: 19000 },
          ],
          formats: [{ format: 'TV_SHORT', count: 12, meanScore: 76, minutesWatched: 900 }],
          statuses: [{ status: 'CURRENT', count: 6, meanScore: 80, minutesWatched: 1200 }],
          releaseYears: [{ releaseYear: 2024, count: 18, meanScore: 84, minutesWatched: 5400 }],
          startYears: [{ startYear: 2023, count: 22, meanScore: 82, minutesWatched: 6600 }],
          studios: [{ studio: { id: 11, name: 'Madhouse' }, count: 14, meanScore: 88, minutesWatched: 6000 }],
          tags: [{ tag: { id: 9, name: 'Magic', category: 'Theme' }, count: 31, meanScore: 84, minutesWatched: 11000 }],
          voiceActors: [
            {
              voiceActor: { id: 95219, name: { full: 'Atsumi Tanezaki' }, image: { large: 'https://example.com/va.jpg' } },
              count: 10,
              meanScore: 86,
              minutesWatched: 4200,
              characterIds: [1, 2, 3],
              mediaIds: [154587],
            },
          ],
          countries: [{ country: 'JP', count: 140, meanScore: 81.8, minutesWatched: 68000 }],
          lengths: [{ length: '7-16', count: 62, meanScore: 81, minutesWatched: 18000 }],
          scores: [{ score: 80, count: 40, meanScore: 80, minutesWatched: 12000 }],
        },
        manga: {
          chaptersRead: 912,
        },
      },
    });

    assert.equal(mapped.overall.count, 142);
    assert.equal(mapped.overall.meanScore, 81.6);
    assert.equal(mapped.overall.standardDeviation, 12.35);
    assert.equal(mapped.overall.chaptersRead, 912);
    assert.equal(mapped.formats[0].label, 'TV Short');
    assert.equal(mapped.statuses[0].label, 'Watching');
    assert.equal(mapped.studios[0].name, 'Madhouse');
    assert.equal(mapped.tags[0].name, 'Magic');
    assert.equal(mapped.voiceActors[0].characterCount, 3);
    assert.equal(mapped.countries[0].label, 'Japan');
    assert.equal(formatAniListFormatStatLabel('OVA'), 'OVA');
    assert.equal(formatAniListStatusStatLabel('REPEATING'), 'Rewatching');
    assert.equal(formatCountryName('KR'), 'South Korea');
  });

  it('normalizes Bio metadata with top 3 genres and Member Since fallback when birthday is absent', () => {
    const bio = normalizeBioMetadata({
      customLocation: '',
      customBirthday: '',
      customAbout: '',
      externalAbout: '<p>Streaming seasonal hits.</p>',
      createdAtSeconds: 1704067200,
      genres: ['Anime', 'Fantasy', 'Drama', 'Sci-Fi', 'Comedy'],
    });

    assert.equal(bio.fromLabel, 'Tokyo, Japan');
    assert.equal(bio.bornFieldTitle, 'Member Since');
    assert.ok(bio.bornValue.includes('2024'));
    assert.equal(bio.topGenresLabel, 'Fantasy / Drama / Sci-Fi');
    assert.equal(bio.aboutText, 'Streaming seasonal hits.');
  });
});
