import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPlayerMetadataBadges,
  buildTechnicalInfoData,
  extractWhitelistedAdvisoryTags,
  formatEpisodeAirDate,
  formatReleaseYearRange,
  formatResolutionLabel,
  parseContentWarnings,
  resolveContentAdvisoryDisplay,
} from './playerMetadata';
import {
  computeVideoTuningFilter,
  DEFAULT_VIDEO_TUNING,
  mergeVideoTuning,
} from './settingsData';

test('parseContentWarnings returns empty when no advisory data is provided', () => {
  assert.deepEqual(parseContentWarnings(undefined), []);
  assert.deepEqual(parseContentWarnings([]), []);
});

test('parseContentWarnings extracts label and severity pairs accurately', () => {
  const warnings = parseContentWarnings([
    'Violence · Moderate',
    'Mild language',
    'Frightening (Mild)',
    'Alcohol/Drugs - Moderate',
  ]);
  assert.deepEqual(warnings, [
    { label: 'Violence', severity: 'Moderate' },
    { label: 'Language', severity: 'Mild' },
    { label: 'Frightening', severity: 'Mild' },
    { label: 'Alcohol/Drugs', severity: 'Moderate' },
  ]);
});

test('formatResolutionLabel maps video heights cleanly', () => {
  assert.equal(formatResolutionLabel(2160), '4K');
  assert.equal(formatResolutionLabel(1080), '1080p');
  assert.equal(formatResolutionLabel(720), '720p');
  assert.equal(formatResolutionLabel(480), '480p');
  assert.equal(formatResolutionLabel(undefined), undefined);
});

test('buildPlayerMetadataBadges prefers real stream metrics and falls back cleanly', () => {
  const badges = buildPlayerMetadataBadges({
    metrics: {
      height: 1080,
      videoCodec: 'hvc1.1.6.L120.90',
      audioCodec: 'mp4a.40.2',
      audioChannels: 'Stereo',
      sourceType: 'WEB-DL',
    },
    fallbackBadges: ['HD'],
    networkOrGroup: 'PenguPlay',
  });
  assert.deepEqual(badges, [
    '1080p',
    'WEB-DL',
    'AAC',
    'Stereo',
    'HEVC',
    'PenguPlay',
  ]);

  assert.deepEqual(
    buildPlayerMetadataBadges({ metrics: {}, fallbackBadges: ['HD', 'SUB'] }),
    ['HD', 'SUB']
  );
});

test('buildTechnicalInfoData formats SOURCE, VIDEO, and AUDIO rows cleanly', () => {
  const data = buildTechnicalInfoData({
    title: "Frieren: Beyond Journey's End",
    releaseYear: '2023',
    seasonNumber: 1,
    episodeNumber: 1,
    stream: {
      m3u8Url: 'https://example.com/master.m3u8',
      subtitles: [],
      headers: {},
      providerName: 'PenguPlay',
      providerId: 'stremio',
      isHls: true,
    },
    metrics: {
      width: 1920,
      height: 1080,
      videoCodec: 'hvc1',
      audioCodec: 'aac',
      frameRate: 23.976,
      bitrateBps: 8_100_000,
      audioChannels: 'Stereo',
      sampleRateHz: 44100,
      audioLanguage: 'English',
    },
  });

  assert.equal(data.providerName, 'PenguPlay');
  assert.ok(data.summaryLine.includes('S01E01'));
  assert.ok(data.summaryLine.includes('~8.1 Mbps'));
  assert.equal(data.videoRows[0].value, 'HEVC');
  assert.equal(data.videoRows[1].value, '1920×1080 (1080p)');
  assert.equal(data.videoRows[2].value, '23.976 fps');
  assert.equal(data.audioRows[2].value, '44.1 kHz');
  assert.equal(data.audioRows[3].value, 'English');
});

test('formatEpisodeAirDate and formatReleaseYearRange handle formatting safely', () => {
  assert.equal(formatReleaseYearRange('2023'), '2023–');
  assert.equal(formatReleaseYearRange('2023–2024'), '2023–2024');
  assert.equal(formatReleaseYearRange(undefined), '');
  assert.ok(formatEpisodeAirDate('2023-09-29T12:00:00Z').includes('2023'));
  assert.equal(formatEpisodeAirDate(''), '');
});

test('mergeVideoTuning and computeVideoTuningFilter preserve defaults and validate input', () => {
  assert.deepEqual(mergeVideoTuning(undefined), DEFAULT_VIDEO_TUNING);
  assert.deepEqual(
    mergeVideoTuning({
      outputPreset: 'sdr-tone-mapped',
      hdrPeakDetection: false,
      toneMapping: 'bt.2390',
    }),
    {
      outputPreset: 'sdr-tone-mapped',
      hdrPeakDetection: false,
      toneMapping: 'bt.2390',
    }
  );
  assert.equal(computeVideoTuningFilter(DEFAULT_VIDEO_TUNING), undefined);
  assert.ok(
    computeVideoTuningFilter({
      outputPreset: 'sdr-tone-mapped',
      hdrPeakDetection: true,
      toneMapping: 'hable',
    })?.includes('contrast(')
  );
  const customFilter = computeVideoTuningFilter({
    ...DEFAULT_VIDEO_TUNING,
    outputPreset: 'custom',
    brightness: 115,
    contrast: 90,
    saturation: 125,
  });
  assert.ok(customFilter?.includes('brightness(1.150)'));
  assert.ok(customFilter?.includes('contrast(0.900)'));
  assert.ok(customFilter?.includes('saturate(1.250)'));
});

test('buildTechnicalInfoData omits unknown fields instead of emitting dash placeholders', () => {
  const data = buildTechnicalInfoData({
    title: 'Your Name',
    seasonNumber: 1,
    episodeNumber: 1,
    stream: null,
    metrics: {},
  });
  assert.deepEqual(data.videoRows, []);
  assert.deepEqual(data.audioRows, []);
});

test('parseContentWarnings does not invent severity when missing', () => {
  const warnings = parseContentWarnings(['Violence']);
  assert.deepEqual(warnings, [{ label: 'Violence', severity: '' }]);
});

test('extractWhitelistedAdvisoryTags filters spoiler/unwhitelisted tags without severity', () => {
  const tags = extractWhitelistedAdvisoryTags([
    { name: 'Gore', rank: 85, isMediaSpoiler: false },
    { name: 'Time Travel', rank: 90, isMediaSpoiler: false },
    { name: 'Nudity', rank: 80, isMediaSpoiler: true },
    { name: 'Alcohol', rank: 60, isMediaSpoiler: false },
  ]);
  assert.deepEqual(tags, ['Gore', 'Alcohol/Drugs']);
});

test('resolveContentAdvisoryDisplay enforces strict 4-tier priority without inventing levels', () => {
  const overrides = {
    'kitsu:11614': { violence: 'mild', profanity: 'moderate' },
  };
  const tierA = resolveContentAdvisoryDisplay({
    kitsuId: 11614,
    overrides,
    advisories: ['Gore'],
    ageRating: 'TV-14',
  });
  assert.equal(tierA.source, 'override');
  assert.deepEqual(tierA.warnings, [
    { label: 'Violence', severity: 'Mild' },
    { label: 'Profanity', severity: 'Moderate' },
  ]);
  assert.equal(tierA.ageRating, 'TV-14');

  const tierB = resolveContentAdvisoryDisplay({
    kitsuId: 99999,
    overrides,
    advisories: ['Violence', 'Frightening/Horror'],
    ageRating: 'TV-14',
  });
  assert.equal(tierB.source, 'tags');
  assert.deepEqual(tierB.warnings, [
    { label: 'Violence', severity: '' },
    { label: 'Frightening/Horror', severity: '' },
  ]);

  const tierC = resolveContentAdvisoryDisplay({
    kitsuId: 99999,
    overrides,
    advisories: [],
    ageRating: 'PG-13',
  });
  assert.equal(tierC.source, 'rating');
  assert.equal(tierC.ageRating, 'PG-13');

  const tierD = resolveContentAdvisoryDisplay({
    kitsuId: 99999,
    overrides,
    advisories: [],
    ageRating: 'NR',
  });
  assert.equal(tierD.source, 'fallback');
  assert.equal(tierD.fallbackText, 'Not yet rated');
});


