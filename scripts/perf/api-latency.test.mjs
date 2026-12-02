/**
 * Tests for scripts/perf/api-latency.mjs.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

import { parsePositiveInt, percentile, runEndpoint } from './api-latency.mjs';

describe('runEndpoint', () => {
  it('counts failed requests and leaves them out of the latencies', async () => {
    let n = 0;
    const server = createServer((_req, res) => {
      res.statusCode = n++ % 2 === 0 ? 200 : 429;
      res.end();
    });
    await new Promise((done) => server.listen(0, done));
    try {
      const url = `http://localhost:${String(server.address().port)}/`;
      const result = await runEndpoint({ url, durationSec: 0.1, connections: 1 });
      assert.ok(result.failures > 0);
      assert.equal(result.latencies.length, result.requests - result.failures);
    } finally {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
    }
  });
});

describe('parsePositiveInt', () => {
  it('accepts a positive integer', () => {
    assert.equal(parsePositiveInt('5', '--duration'), 5);
  });

  it('rejects 0, negatives, fractions and non-numbers with the flag name', () => {
    for (const bad of ['0', '-1', '1.5', 'abc']) {
      assert.throws(
        () => parsePositiveInt(bad, '--duration'),
        new RegExp(`api-latency: --duration must be a positive integer, got "${bad}"`),
      );
    }
  });
});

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
