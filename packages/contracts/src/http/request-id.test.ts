import { describe, expect, it } from 'vitest';
import { isValidRequestId, REQUEST_ID_PATTERN } from './request-id.js';

describe('REQUEST_ID_PATTERN', () => {
  it('matches 1-64 chars of [A-Za-z0-9._-] and nothing else', () => {
    expect(REQUEST_ID_PATTERN.test('a')).toBe(true);
    expect(REQUEST_ID_PATTERN.test('a'.repeat(64))).toBe(true);
    expect(REQUEST_ID_PATTERN.test('a'.repeat(65))).toBe(false);
    expect(REQUEST_ID_PATTERN.test('')).toBe(false);
    expect(REQUEST_ID_PATTERN.test('id with spaces')).toBe(false);
    expect(REQUEST_ID_PATTERN.test('<script>')).toBe(false);
  });
});

describe('isValidRequestId', () => {
  it.each([
    '0193f2c1-7f0b-7cc3-b8f0-9c2c1a2b3c4d',
    '01ARZ3NDEKTSV4RRFFQ69G5FAV',
    'live-check-rid-123',
  ])('accepts %s', (value) => {
    expect(isValidRequestId(value)).toBe(true);
  });

  it.each(['', 'a'.repeat(65), 'id with spaces', '<script>', 'ünïcode'])('rejects %j', (value) => {
    expect(isValidRequestId(value)).toBe(false);
  });

  it('rejects non-strings', () => {
    expect(isValidRequestId(undefined)).toBe(false);
    expect(isValidRequestId(null)).toBe(false);
    expect(isValidRequestId(123)).toBe(false);
    expect(isValidRequestId({ id: 'a' })).toBe(false);
  });
});
