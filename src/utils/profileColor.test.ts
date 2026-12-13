import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BANNER_PRESETS,
  deriveProfilePaletteFromHex,
  deriveProfilePaletteFromRgb,
  parseHexColor,
  resolveProfileBackgroundState,
  rgbToHex,
  sampleDominantRgbFromPixelData,
} from './profileColor';

describe('profileColor extraction and palette derivation', () => {
  it('parses 3-digit and 6-digit hex colors cleanly', () => {
    assert.deepEqual(parseHexColor('#f0a'), { r: 255, g: 0, b: 170 });
    assert.deepEqual(parseHexColor('#2E8B57'), { r: 46, g: 139, b: 87 });
    assert.equal(parseHexColor('not-a-hex'), null);
    assert.equal(rgbToHex(46, 139, 87), '#2E8B57');
  });

  it('derives dark-contrast profile gradient palettes preserving artwork hue', () => {
    // Crimson/red artwork
    const redPalette = deriveProfilePaletteFromHex('#D92B3A');
    const redRgb = parseHexColor(redPalette.topGlow)!;
    assert.ok(redRgb.r > redRgb.g && redRgb.r > redRgb.b, 'crimson artwork must keep red topGlow dominance');
    assert.ok(redRgb.r < 170, 'topGlow lightness stays dark enough for legible white typography');

    // Emerald/green artwork
    const greenPalette = deriveProfilePaletteFromHex('#22C55E');
    const greenRgb = parseHexColor(greenPalette.topGlow)!;
    assert.ok(greenRgb.g > greenRgb.r && greenRgb.g > greenRgb.b, 'green artwork must keep green topGlow dominance');

    // Neutral monochrome artwork stays slate-tinted instead of shifting to bright neon blue
    const grayPalette = deriveProfilePaletteFromRgb(220, 220, 220);
    const grayRgb = parseHexColor(grayPalette.topGlow)!;
    assert.ok(Math.abs(grayRgb.r - grayRgb.b) < 25, 'neutral gray image keeps muted neutral slate tone');
  });

  it('samples vibrant pixels and prioritizes the lower transition half of pixel buffers', () => {
    // Build a 2x2 RGBA buffer:
    // Top row: bright washed white (ignored/low weight)
    // Bottom row: saturated warm sakura pink (#EA4C89 -> 234, 76, 137)
    const buffer = new Uint8ClampedArray([
      252, 252, 252, 255,
      250, 250, 250, 255,
      234, 76, 137, 255,
      234, 76, 137, 255,
    ]);
    const sampled = sampleDominantRgbFromPixelData(buffer, 2, 2);
    assert.ok(sampled);
    assert.equal(sampled.r, 234);
    assert.equal(sampled.g, 76);
    assert.equal(sampled.b, 137);
  });

  it('resolves profile background sources with precedence for custom URL, preset, and top anime artwork', () => {
    const customUrlState = resolveProfileBackgroundState({
      userBannerSetting: 'https://cdn.example.com/my-banner.jpg',
      topAnimeHeroUrl: 'https://cdn.example.com/anime.jpg',
      topAnimeCoverColor: '#FF453A',
    });
    assert.equal(customUrlState.bannerPreset, null);
    assert.equal(customUrlState.heroImageUrl, 'https://cdn.example.com/my-banner.jpg');

    const presetState = resolveProfileBackgroundState({
      userBannerSetting: 'sunset',
      topAnimeHeroUrl: 'https://cdn.example.com/anime.jpg',
    });
    assert.equal(presetState.bannerPreset?.id, 'sunset');
    assert.equal(presetState.heroImageUrl, undefined);
    assert.equal(presetState.initialPalette.sourceHex, BANNER_PRESETS.sunset.dominantHex);

    const animeState = resolveProfileBackgroundState({
      userBannerSetting: '',
      topAnimeHeroUrl: 'https://cdn.example.com/frieren.jpg',
      topAnimeCoverColor: '#76D6FF',
    });
    assert.equal(animeState.heroImageUrl, 'https://cdn.example.com/frieren.jpg');
    assert.equal(animeState.initialPalette.sourceHex, '#76D6FF');
    assert.ok(animeState.initialPalette.accentHex.startsWith('#'));
  });
});

describe('palette image loading', () => {
  it('routes AniList artwork through the same-origin proxy without proxying unrelated hosts', async () => {
    const { paletteImageSource } = await import('./profileColor');
    const banner = 'https://s4.anilist.co/file/anilistcdn/user/banner/example.jpg';
    assert.equal(paletteImageSource(banner), `/api/proxy?url=${encodeURIComponent(banner)}`);
    assert.equal(paletteImageSource('https://cdn.myanimelist.net/banner.jpg'), null);
    assert.equal(paletteImageSource('https://example.com/image.jpg'), 'https://example.com/image.jpg');
    assert.equal(paletteImageSource('/my-banner.jpg'), '/my-banner.jpg');
    assert.equal(paletteImageSource('https://s4.anilist.co.evil.test/image.jpg'), 'https://s4.anilist.co.evil.test/image.jpg');
  });
});
