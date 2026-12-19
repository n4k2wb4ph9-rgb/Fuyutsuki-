import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getAnimeArtworkUrl,
  getAnimeDisplayTitle,
} from './animePresentation';

const anime = {
  title: 'Boku no Hero Academia',
  englishTitle: 'My Hero Academia',
  romajiTitle: 'Boku no Hero Academia',
  nativeTitle: '僕のヒーローアカデミア',
  posterUrl: 'poster.jpg',
  bannerImage: 'banner.jpg',
};

describe('anime presentation preferences', () => {
  it('selects the configured title language and falls back to the canonical title', () => {
    assert.equal(getAnimeDisplayTitle(anime, 'english'), 'My Hero Academia');
    assert.equal(getAnimeDisplayTitle(anime, 'romaji'), 'Boku no Hero Academia');
    assert.equal(getAnimeDisplayTitle(anime, 'native'), '僕のヒーローアカデミア');
    assert.equal(getAnimeDisplayTitle({ title: 'Fallback title' }, 'native'), 'Fallback title');
    assert.equal(getAnimeDisplayTitle({ title: '  ' }, 'english'), 'Unknown Anime');
  });

  it('uses explicit style-specific artwork before source fallback ordering', () => {
    const withVariants = {
      ...anime,
      artworkVariants: {
        international: { poster: 'intl-poster.jpg', landscape: 'intl-wide.jpg' },
        japanese: { poster: 'jp-poster.jpg', landscape: 'jp-wide.jpg' },
        textless: { poster: 'clean-poster.jpg', landscape: 'clean-wide.jpg' },
      },
    };

    assert.equal(getAnimeArtworkUrl(withVariants, 'international', 'poster'), 'intl-poster.jpg');
    assert.equal(getAnimeArtworkUrl(withVariants, 'japanese', 'hero'), 'jp-wide.jpg');
    assert.equal(getAnimeArtworkUrl(withVariants, 'textless', 'poster'), 'clean-poster.jpg');
  });

  it('keeps valid source images when a requested artwork variant is unavailable', () => {
    assert.equal(getAnimeArtworkUrl(anime, 'international', 'poster', 'supplied.jpg'), 'supplied.jpg');
    assert.equal(getAnimeArtworkUrl(anime, 'japanese', 'poster', 'supplied.jpg'), 'supplied.jpg');
    assert.equal(getAnimeArtworkUrl(anime, 'textless', 'poster', 'supplied.jpg'), 'supplied.jpg');
    assert.equal(getAnimeArtworkUrl(anime, 'japanese', 'poster'), 'poster.jpg');
    assert.equal(getAnimeArtworkUrl(anime, 'textless', 'landscape'), 'banner.jpg');
    assert.equal(getAnimeArtworkUrl(undefined, 'international', 'poster', 'supplied.jpg'), 'supplied.jpg');
    assert.equal(getAnimeArtworkUrl(undefined, 'international', 'poster'), undefined);
  });
});
