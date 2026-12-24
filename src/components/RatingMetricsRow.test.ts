import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatPercentRatingMetric } from './RatingMetricsRow';

test('formatPercentRatingMetric handles missing and placeholder ratings without throwing', () => {
  assert.equal(formatPercentRatingMetric(undefined), '—');
  assert.equal(formatPercentRatingMetric(''), '—');
  assert.equal(formatPercentRatingMetric('—'), '—');
  assert.equal(formatPercentRatingMetric('-'), '—');
});

test('formatPercentRatingMetric normalizes percent values without duplicating the suffix', () => {
  assert.equal(formatPercentRatingMetric('92'), '92%');
  assert.equal(formatPercentRatingMetric(' 88% '), '88%');
});
