/**
 * Tests for scripts/perf/lhci.mjs annotation formatting (AC-M14.4).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { formatAnnotation } from './lhci.mjs';

describe('formatAnnotation', () => {
  it('prints a warning for a warn-level assertion', () => {
    assert.equal(
      formatAnnotation({
        url: 'http://localhost:3000/login',
        auditId: 'categories:performance',
        level: 'warn',
        actual: 0.82,
        expected: 0.9,
      }),
      '::warning::LHCI http://localhost:3000/login categories:performance: 0.82 < expected 0.9',
    );
  });

  it('prints an error for an error-level assertion, preferring auditProperty', () => {
    assert.equal(
      formatAnnotation({
        url: 'http://localhost:3000/',
        auditId: 'uses-long-cache-ttl',
        auditProperty: 'score',
        level: 'error',
        actual: 0.5,
        expected: 0.9,
      }),
      '::error::LHCI http://localhost:3000/ score: 0.5 < expected 0.9',
    );
  });
});
