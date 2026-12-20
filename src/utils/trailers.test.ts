import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractYouTubeVideoId,
  mergeUniqueTrailers,
  parseJikanPromoVideos,
} from './trailers';

describe('trailers utilities', () => {
  it('extractYouTubeVideoId parses raw keys, watch, short, and embed URLs', () => {
    assert.equal(extractYouTubeVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(
      extractYouTubeVideoId('https://www.youtube.com/watch?v=abc123def45&feature=share'),
      'abc123def45',
    );
    assert.equal(extractYouTubeVideoId('https://youtu.be/xyz987uvw65'), 'xyz987uvw65');
    assert.equal(
      extractYouTubeVideoId('https://www.youtube-nocookie.com/embed/qwe123rty45?rel=0'),
      'qwe123rty45',
    );
    assert.equal(extractYouTubeVideoId('https://example.com/video.mp4'), null);
  });

  it('parseJikanPromoVideos returns every promo/PV/teaser without capping', () => {
    const mock = {
      data: {
        promo: [
          {
            title: 'PV 1',
            trailer: {
              youtube_id: 'aaa111bbb22',
              url: 'https://www.youtube.com/watch?v=aaa111bbb22',
              images: { maximum_image_url: 'https://img.example/pv1.jpg' },
            },
          },
          {
            title: 'Teaser 2',
            trailer: {
              youtube_id: 'ccc333ddd44',
              url: 'https://www.youtube.com/watch?v=ccc333ddd44',
              images: { large_image_url: 'https://img.example/pv2.jpg' },
            },
          },
          {
            title: 'Official Commercial CM',
            trailer: {
              embed_url: 'https://www.youtube.com/embed/eee555fff66?enablejsapi=1',
              images: {},
            },
          },
        ],
      },
    };

    const parsed = parseJikanPromoVideos(mock);
    assert.equal(parsed.length, 3);
    assert.equal(parsed[0].key, 'aaa111bbb22');
    assert.equal(parsed[0].type, 'Trailer');
    assert.equal(parsed[0].thumbnailUrl, 'https://img.example/pv1.jpg');
    assert.equal(parsed[1].type, 'Teaser');
    assert.equal(parsed[2].key, 'eee555fff66');
    assert.equal(parsed[2].type, 'Commercial');
    assert.equal(parsed[2].thumbnailUrl, 'https://img.youtube.com/vi/eee555fff66/hqdefault.jpg');
  });

  it('mergeUniqueTrailers keeps all unique trailers across TMDB, MAL, and AniList and enriches metadata', () => {
    const tmdb = [
      {
        id: 'tmdb-1',
        key: 'aaa111bbb22',
        site: 'YouTube',
        title: 'Official Trailer',
        type: 'Trailer',
        publishedAt: '2024-03-15T00:00:00.000Z',
        url: 'https://www.youtube.com/watch?v=aaa111bbb22',
      },
      {
        id: 'tmdb-2',
        key: 'bbb222ccc33',
        site: 'YouTube',
        title: 'Teaser',
        type: 'Teaser',
        url: 'https://www.youtube.com/watch?v=bbb222ccc33',
      },
    ];
    const mal = [
      {
        id: 'mal-aaa111bbb22',
        key: 'aaa111bbb22',
        title: 'PV 1',
        thumbnailUrl: 'https://img.example/better-thumb.jpg',
        url: 'https://www.youtube.com/watch?v=aaa111bbb22',
      },
      {
        id: 'mal-ddd444eee55',
        key: 'ddd444eee55',
        title: 'PV 3',
        url: 'https://www.youtube.com/watch?v=ddd444eee55',
      },
    ];
    const anilist = [
      {
        id: 'anilist-1',
        title: 'Show Trailer',
        url: 'https://youtu.be/fff666ggg77',
      },
    ];

    const merged = mergeUniqueTrailers(tmdb, mal, anilist);
    assert.equal(merged.length, 4);
    assert.deepEqual(
      merged.map((t) => t.key),
      ['aaa111bbb22', 'bbb222ccc33', 'ddd444eee55', 'fff666ggg77'],
    );
    assert.equal(merged[0].title, 'Official Trailer');
    assert.equal(merged[0].publishedAt, '2024-03-15T00:00:00.000Z');
    assert.equal(merged[0].thumbnailUrl, 'https://img.example/better-thumb.jpg');
  });
});
