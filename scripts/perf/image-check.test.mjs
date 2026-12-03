/**
 * Tests for scripts/perf/image-check.mjs (AC-M14.5).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { checkImages, isAdvisory, isContainerdStore, sumHistoryBytes } from './image-check.mjs';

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

describe('isContainerdStore', () => {
  it('detects the containerd snapshotter driver status', () => {
    assert.equal(isContainerdStore('[["driver-type","io.containerd.snapshotter.v1"]]'), true);
  });

  it('is false for the classic overlay2 driver status and empty output', () => {
    assert.equal(isContainerdStore('[["Backing Filesystem","extfs"]]'), false);
    assert.equal(isContainerdStore(''), false);
  });
});

describe('sumHistoryBytes', () => {
  it('sums the integer lines and ignores blank lines', () => {
    assert.equal(sumHistoryBytes('0\n85200000\n\n127000000\n'), 212200000);
  });

  it('returns 0 for empty output', () => {
    assert.equal(sumHistoryBytes(''), 0);
  });

  it('throws on a non-integer line', () => {
    assert.throws(() => sumHistoryBytes('12\nabc\n'), /unexpected docker history size "abc"/);
  });
});

describe('isAdvisory', () => {
  it('is advisory only on the containerd store outside CI', () => {
    assert.equal(isAdvisory(true, {}), true);
    assert.equal(isAdvisory(true, { CI: 'true' }), false);
    assert.equal(isAdvisory(false, {}), false);
  });
});
