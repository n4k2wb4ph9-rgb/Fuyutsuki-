import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ambientHexGradient, getAmbientColorLevels } from './ambientColor';

test('ambient intensity is clamped and increases both artwork and gradient opacity', () => {
  assert.deepEqual(getAmbientColorLevels(-1), { amount: 0, imageOpacity: 0, gradientOpacity: 0 });
  const low = getAmbientColorLevels(25);
  const high = getAmbientColorLevels(100);
  assert.ok(high.imageOpacity > low.imageOpacity);
  assert.ok(high.gradientOpacity > low.gradientOpacity);
  assert.deepEqual(getAmbientColorLevels(200), high);
  assert.deepEqual(getAmbientColorLevels(NaN), getAmbientColorLevels(55));
});

test('fallback gradient validates and expands hex colors', () => {
  assert.match(ambientHexGradient('#abc')!, /#aabbcc88/);
  assert.match(ambientHexGradient('#123456')!, /#12345655/);
  assert.equal(ambientHexGradient('invalid'), undefined);
});
