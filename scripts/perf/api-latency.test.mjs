/**
 * Tests for scripts/perf/api-latency.mjs percentile (nearest-rank).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { percentile } from './api-latency.mjs';

describe('percentile', () => {
  const sorted = Array.from({ length: 100 }, (_, i) => i + 1);

  it('uses nearest-rank on a sorted list', () => {
    assert.equal(percentile(sorted, 50), 50);
    assert.equal(percentile(sorted, 95), 95);
    assert.equal(percentile(sorted, 99), 99);
    assert.equal(percentile(sorted, 100), 100);
  });

  it('returns the first element for tiny p and NaN for empty input', () => {
    assert.equal(percentile(sorted, 0.1), 1);
    assert.equal(percentile([7, 9], 50), 7);
    assert.ok(Number.isNaN(percentile([], 50)));
  });
});
