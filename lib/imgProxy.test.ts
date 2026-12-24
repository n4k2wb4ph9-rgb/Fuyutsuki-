import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ImgProxyError,
  fetchAllowlistedImage,
  isAllowedImageContentType,
  validateImgProxyUrl,
} from './imgProxy.ts';

test('validateImgProxyUrl allows approved image CDNs over http/https only', () => {
  assert.ok(validateImgProxyUrl('https://image.tmdb.org/t/p/w780/poster.jpg'));
  assert.ok(validateImgProxyUrl('https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx1.jpg'));
  assert.ok(validateImgProxyUrl('https://media.kitsu.app/anime/poster_images/1/large.jpg'));
  assert.ok(validateImgProxyUrl('https://media.kitsu.io/anime/poster_images/1/large.jpg'));
  assert.ok(validateImgProxyUrl('https://cdn.myanimelist.net/images/anime/1/1.jpg'));
  assert.ok(validateImgProxyUrl('https://www.anikura.club/media/anime/1/poster.jpg'));
  assert.ok(validateImgProxyUrl('https://anikura.club/media/anime/1/poster.jpg'));
});

test('validateImgProxyUrl rejects disallowed hosts, credentials, private IPs, and non-standard ports', () => {
  assert.equal(validateImgProxyUrl('https://evil.example/poster.jpg'), null);
  assert.equal(validateImgProxyUrl('https://image.tmdb.org.evil.com/poster.jpg'), null);
  assert.equal(validateImgProxyUrl('http://127.0.0.1/poster.jpg'), null);
  assert.equal(validateImgProxyUrl('http://169.254.169.254/latest/meta-data/'), null);
  assert.equal(validateImgProxyUrl('http://localhost:3000/icon.png'), null);
  assert.equal(validateImgProxyUrl('https://user:pass@image.tmdb.org/t/p/w780/a.jpg'), null);
  assert.equal(validateImgProxyUrl('https://image.tmdb.org:8443/t/p/w780/a.jpg'), null);
  assert.equal(validateImgProxyUrl('file:///etc/passwd'), null);
  assert.equal(validateImgProxyUrl('javascript:alert(1)'), null);
  assert.equal(validateImgProxyUrl('data:image/png;base64,abc'), null);
});

test('isAllowedImageContentType accepts raster images and rejects svg/html/json', () => {
  assert.equal(isAllowedImageContentType('image/jpeg'), true);
  assert.equal(isAllowedImageContentType('image/png; charset=binary'), true);
  assert.equal(isAllowedImageContentType('image/webp'), true);
  assert.equal(isAllowedImageContentType('image/svg+xml'), false);
  assert.equal(isAllowedImageContentType('text/html; charset=utf-8'), false);
  assert.equal(isAllowedImageContentType('application/json'), false);
  assert.equal(isAllowedImageContentType(null), false);
});

test('fetchAllowlistedImage follows allowlisted redirects and rejects redirects to disallowed hosts', async () => {
  const okBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  let step = 0;
  const result = await fetchAllowlistedImage('https://anikura.club/media/anime/1/poster.jpg', {
    fetchUpstream: async (url) => {
      step += 1;
      if (step === 1) {
        return new Response(null, {
          status: 302,
          headers: { location: 'https://image.tmdb.org/t/p/w780/final.png' },
        });
      }
      assert.equal(String(url), 'https://image.tmdb.org/t/p/w780/final.png');
      return new Response(okBytes, {
        status: 200,
        headers: { 'content-type': 'image/png' },
      });
    },
  });
  assert.equal(result.contentType, 'image/png');
  assert.deepEqual(Array.from(result.bytes), Array.from(okBytes));

  await assert.rejects(
    () =>
      fetchAllowlistedImage('https://anikura.club/media/anime/1/poster.jpg', {
        fetchUpstream: async () =>
          new Response(null, {
            status: 302,
            headers: { location: 'https://169.254.169.254/secret.png' },
          }),
      }),
    (err: unknown) => err instanceof ImgProxyError && err.status === 403
  );

  await assert.rejects(
    () =>
      fetchAllowlistedImage('https://image.tmdb.org/t/p/w780/not-image.jpg', {
        fetchUpstream: async () =>
          new Response('<svg></svg>', {
            status: 200,
            headers: { 'content-type': 'image/svg+xml' },
          }),
      }),
    (err: unknown) => err instanceof ImgProxyError && err.status === 415
  );
});
