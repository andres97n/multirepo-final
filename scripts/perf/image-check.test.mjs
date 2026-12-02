/**
 * Tests for scripts/perf/image-check.mjs (AC-M14.5).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { checkImages } from './image-check.mjs';

const budgets = { images: { api: { maxMb: 340 }, web: { maxMb: 297 } } };

describe('checkImages', () => {
  it('flags an image over its maxMb', () => {
    const rows = checkImages(budgets, { api: 'smoke-api' }, () => 341_000_000);
    assert.deepEqual(rows, [{ key: 'api', image: 'smoke-api', mb: 341, maxMb: 340, ok: false }]);
  });

  it('passes an image under its maxMb, using bytes / 1e6', () => {
    const rows = checkImages(budgets, { web: 'smoke-web' }, () => 269_822_167);
    assert.deepEqual(rows, [{ key: 'web', image: 'smoke-web', mb: 269.8, maxMb: 297, ok: true }]);
  });

  it('rejects an image key without a budget', () => {
    assert.throws(
      () => checkImages(budgets, { worker: 'smoke-worker' }, () => 1),
      /no images\.worker budget/,
    );
    assert.throws(
      () => checkImages(budgets, { constructor: 'smoke-worker' }, () => 1),
      /no images\.constructor budget/,
    );
  });
});
