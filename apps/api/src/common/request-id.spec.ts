import { describe, expect, it } from 'vitest';
import { generateRequestId, isValidRequestId, resolveRequestId } from './request-id';

const UUID_V4 = '123e4567-e89b-12d3-a456-426614174000';
const ULID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
/** A uuid v7 (version nibble `7`) — what `generateRequestId` mints. */
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('isValidRequestId', () => {
  it('accepts a uuid', () => {
    expect(isValidRequestId(UUID_V4)).toBe(true);
  });

  it('accepts a ulid', () => {
    expect(isValidRequestId(ULID)).toBe(true);
  });

  it('accepts a plain trace id like the web echoes (FR-4.3)', () => {
    expect(isValidRequestId('live-check-rid-123')).toBe(true);
  });

  it('rejects a value longer than 64 characters', () => {
    expect(isValidRequestId('a'.repeat(65))).toBe(false);
    expect(isValidRequestId('a'.repeat(200))).toBe(false);
  });

  it('rejects <script>', () => {
    expect(isValidRequestId('<script>')).toBe(false);
  });

  it('rejects values with spaces', () => {
    expect(isValidRequestId('id with spaces')).toBe(false);
  });

  it('rejects non-strings and empty values', () => {
    expect(isValidRequestId(undefined)).toBe(false);
    expect(isValidRequestId('')).toBe(false);
    expect(isValidRequestId(123)).toBe(false);
  });
});

describe('resolveRequestId', () => {
  it('echoes a valid uuid', () => {
    expect(resolveRequestId(UUID_V4)).toBe(UUID_V4);
  });

  it('echoes a valid ulid', () => {
    expect(resolveRequestId(ULID)).toBe(ULID);
  });

  it('echoes a plain trace id (same rule as the web, FR-4.3)', () => {
    expect(resolveRequestId('live-check-rid-123')).toBe('live-check-rid-123');
  });

  it('replaces a 65-character value with a fresh uuid v7', () => {
    const resolved = resolveRequestId('a'.repeat(65));
    expect(resolved).not.toBe('a'.repeat(65));
    expect(UUID_V7.test(resolved)).toBe(true);
  });

  it('replaces <script> with a fresh uuid v7', () => {
    const resolved = resolveRequestId('<script>');
    expect(resolved).not.toBe('<script>');
    expect(UUID_V7.test(resolved)).toBe(true);
  });

  it('replaces an empty value with a fresh uuid v7', () => {
    expect(UUID_V7.test(resolveRequestId(''))).toBe(true);
  });

  it('replaces a value with spaces with a fresh uuid v7', () => {
    expect(resolveRequestId('id with spaces')).toMatch(UUID_V7);
  });

  it('generates valid ids', () => {
    expect(isValidRequestId(generateRequestId())).toBe(true);
  });
});
