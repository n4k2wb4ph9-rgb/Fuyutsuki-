import test from 'node:test';
import assert from 'node:assert/strict';
import { AnimePaheResolver, AniPmResolver, resolveStreamWithFallbacks } from './index';

test('AniPmResolver produces correct .m3u8 stream and referer', async () => {
  const resolver = new AniPmResolver();
  const stream = await resolver.resolve({ title: 'Solo Leveling', episode: 1, audio: 'sub' });
  assert.equal(stream.source, 'Ani.pm');
  assert.match(stream.url, /\.m3u8$/);
  assert.equal(stream.referer, 'https://ani.pm/');
});

test('AnimePaheResolver produces correct .m3u8 stream and referer', async () => {
  const resolver = new AnimePaheResolver();
  const stream = await resolver.resolve({ title: 'Solo Leveling', episode: 2, audio: 'dub' });
  assert.equal(stream.source, 'AnimePahe');
  assert.match(stream.url, /\.m3u8$/);
  assert.equal(stream.referer, 'https://animepahe.ru/');
});

test('resolveStreamWithFallbacks cascades across resolvers', async () => {
  const stream = await resolveStreamWithFallbacks({ title: 'Frieren', episode: 1, audio: 'sub' });
  assert.ok(stream.url);
  assert.ok(stream.source);
});

test('GogoAnimeResolver produces correct .m3u8 stream and referer', async () => {
  const resolver = new (await import('./gogoanime')).GogoAnimeResolver();
  const stream = await resolver.resolve({ title: 'Chainsaw Man', episode: 1, audio: 'sub' });
  assert.equal(stream.source, 'GogoAnime');
  assert.match(stream.url, /\.m3u8$/);
  assert.equal(stream.referer, 'https://gogoanime.gg/');
});

