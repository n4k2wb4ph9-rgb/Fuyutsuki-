import test from 'node:test';
import assert from 'node:assert/strict';
import {
  inferSubtitleFormat,
  normalizeScraperTitle,
  pickBestMatchingShow,
  resolveAnimeEpisodeStream,
  type ScrapedShow,
} from './index.ts';

test('normalizeScraperTitle handles strings, multilingual objects, and empty values', () => {
  assert.equal(normalizeScraperTitle('Solo Leveling'), 'Solo Leveling');
  assert.equal(
    normalizeScraperTitle({ english: 'Frieren', romaji: 'Sousou no Frieren' }),
    'Frieren'
  );
  assert.equal(
    normalizeScraperTitle({ romaji: 'Sousou no Frieren', userPreferred: 'Frieren' }),
    'Sousou no Frieren'
  );
  assert.equal(normalizeScraperTitle(undefined), 'Untitled');
});

test('inferSubtitleFormat detects vtt, ass, ssa, and srt ignoring query params', () => {
  assert.equal(inferSubtitleFormat('https://cdn.example.com/sub.ass?v=1'), 'ass');
  assert.equal(inferSubtitleFormat('https://cdn.example.com/sub.ssa'), 'ssa');
  assert.equal(inferSubtitleFormat('https://cdn.example.com/sub.srt'), 'srt');
  assert.equal(inferSubtitleFormat('https://cdn.example.com/sub.vtt?t=9'), 'vtt');
});

test('pickBestMatchingShow prioritizes exact then partial matches', () => {
  const shows: ScrapedShow[] = [
    { id: '1', title: 'Solo Leveling: Arise from the Shadow' },
    { id: '2', title: 'Solo Leveling' },
  ];

  assert.equal(pickBestMatchingShow(shows, 'solo leveling')?.id, '2');
  assert.equal(pickBestMatchingShow(shows, 'Arise')?.id, '1');
  assert.equal(pickBestMatchingShow([], 'Solo Leveling'), null);
});

test('resolveAnimeEpisodeStream falls back cleanly when SCRAPER_BASE_URL is unset', async () => {
  const prev = process.env.SCRAPER_BASE_URL;
  delete process.env.SCRAPER_BASE_URL;

  try {
    const stream = await resolveAnimeEpisodeStream({
      title: 'Solo Leveling',
      episode: 1,
      audio: 'sub',
    });
    assert.equal(stream.configured, false);
    assert.equal(stream.isHls, true);
    assert.match(stream.m3u8Url, /^https:\/\/.*\.m3u8/);
    assert.deepEqual(stream.intro, { start: 30, end: 115 });
  } finally {
    if (prev !== undefined) {
      process.env.SCRAPER_BASE_URL = prev;
    }
  }
});
