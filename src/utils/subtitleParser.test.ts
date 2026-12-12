import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomSubtitleStyle,
  DEFAULT_PLAYER_SUBTITLE_APPEARANCE,
  findActiveSubtitleCue,
  getNormalizedLanguageName,
  groupSubtitlesByLanguage,
  parseSubtitleCues,
  type PlayerSubtitleTrack,
} from './subtitleParser';

test('parseSubtitleCues parses VTT cues, strips tags, and skips headers', () => {
  const sampleVtt = `WEBVTT

NOTE comment block

1
00:00:01.200 --> 00:00:04.500 align:center
<i>Welcome</i> to <b>Tokyo</b>!

2
00:00:05.000 --> 00:00:08.000
Second line&amp;more
{\\an8}Up top`;

  const cues = parseSubtitleCues(sampleVtt);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].startSeconds, 1.2);
  assert.equal(cues[0].endSeconds, 4.5);
  assert.equal(cues[0].text, 'Welcome to Tokyo!');
  assert.equal(cues[1].text, 'Second line&more\nUp top');
});

test('parseSubtitleCues parses SRT timestamps with commas', () => {
  const sampleSrt = `1
00:01:02,500 --> 00:01:05,000
Cherry blossoms fall at five centimeters per second.`;

  const cues = parseSubtitleCues(sampleSrt);
  assert.equal(cues.length, 1);
  assert.equal(cues[0].startSeconds, 62.5);
  assert.equal(cues[0].endSeconds, 65);
  assert.match(cues[0].text, /Cherry blossoms fall/);
});

test('findActiveSubtitleCue applies positive and negative subtitle delay', () => {
  const cues = parseSubtitleCues(`WEBVTT

00:00:02.000 --> 00:00:04.000
Delayed cue`);

  assert.equal(findActiveSubtitleCue(cues, 2.5, 0)?.text, 'Delayed cue');
  // +1.0s delay pushes cue to appear at 3.0s..5.0s
  assert.equal(findActiveSubtitleCue(cues, 2.5, 1.0), null);
  assert.equal(findActiveSubtitleCue(cues, 3.5, 1.0)?.text, 'Delayed cue');
});

test('groupSubtitlesByLanguage normalizes codes and sorts English first', () => {
  const tracks: PlayerSubtitleTrack[] = [
    {
      id: 't1',
      url: '/mock-es.vtt',
      resolvedUrl: '/mock-es.vtt',
      lang: 'es-419',
      normalizedLanguage: 'es-419',
      providerBadge: 'OpenSubtitles',
      trackCode: '80012',
    },
    {
      id: 't2',
      url: '/mock-en1.vtt',
      resolvedUrl: '/mock-en1.vtt',
      lang: 'eng',
      normalizedLanguage: 'eng',
      providerBadge: 'Animee',
      trackCode: '10042',
    },
    {
      id: 't3',
      url: '/mock-en2.vtt',
      resolvedUrl: '/mock-en2.vtt',
      lang: 'English',
      normalizedLanguage: 'English',
      providerBadge: 'OpenSubtitles',
      trackCode: '10043',
    },
  ];

  assert.equal(getNormalizedLanguageName('es-419'), 'Spanish');
  assert.equal(getNormalizedLanguageName('eng'), 'English');

  const groups = groupSubtitlesByLanguage(tracks);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].language, 'English');
  assert.equal(groups[0].count, 2);
  assert.equal(groups[1].language, 'Spanish');
  assert.equal(groups[1].count, 1);
});

test('buildCustomSubtitleStyle reflects bold, color, fontSizePx, backgroundOpacity, and shadow', () => {
  const style = buildCustomSubtitleStyle({
    ...DEFAULT_PLAYER_SUBTITLE_APPEARANCE,
    textColor: '#FDE047',
    textOpacity: 100,
    fontSizePx: 25,
    bold: true,
    backgroundColor: '#000000',
    backgroundOpacity: 30,
    outlineEnabled: false,
    dropShadowEnabled: true,
  });

  assert.equal(style.fontSize, '25px');
  assert.equal(style.fontWeight, 700);
  assert.equal(style.color, 'rgba(253, 224, 71, 1)');
  assert.equal(style.backgroundColor, 'rgba(0, 0, 0, 0.3)');
  assert.equal(style.textShadow, '0 2px 6px rgba(0, 0, 0, 0.85)');
});
