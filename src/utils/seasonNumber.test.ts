import test from 'node:test';
import assert from 'node:assert/strict';
import { getDefaultSeasonNumber, parseSeasonDescriptor } from './seasonNumber';

test('parses numbered and ordinal season titles', () => {
  assert.equal(parseSeasonDescriptor('My Hero Academia Season 6').seasonNumber, 6);
  assert.equal(parseSeasonDescriptor('Boku no Hero Academia 6th Season').seasonNumber, 6);
  assert.equal(parseSeasonDescriptor('Series Season Eight').seasonNumber, 8);
});

test('uses relation order for named final season and maps Specials/OVA to season zero', () => {
  assert.deepEqual(parseSeasonDescriptor('Attack on Titan Final Season', 4), {
    seasonNumber: 4, isSpecials: false, label: 'Season 4',
  });
  assert.deepEqual(parseSeasonDescriptor('My Hero Academia Specials', 9), {
    seasonNumber: 0, isSpecials: true, label: 'Specials',
  });
  assert.deepEqual(parseSeasonDescriptor('OVA', 9), {
    seasonNumber: 0, isSpecials: true, label: 'Specials',
  });
  assert.equal(parseSeasonDescriptor('Extra', 3, 'OVA').seasonNumber, 0);
});


test('defaults playback to Season 1 when Specials appears first', () => {
  assert.equal(getDefaultSeasonNumber([
    { seasonNumber: 0 },
    { seasonNumber: 1 },
    { seasonNumber: 2 },
  ]), 1);
  assert.equal(getDefaultSeasonNumber([{ seasonNumber: 2 }, { seasonNumber: 0 }]), 2);
  assert.equal(getDefaultSeasonNumber([{ seasonNumber: 0 }]), 1);
});
