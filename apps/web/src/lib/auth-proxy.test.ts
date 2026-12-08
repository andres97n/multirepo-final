import { describe, beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import type { TokenPair } from '@repo/contracts/auth';

vi.mock('./env', () => ({
  env: {
    API_URL: 'http://localhost:3001',
    API_TIMEOUT_MS: 5000,
    // @module:auth
    APP_ORIGIN: 'http://localhost:3000',
    SESSION_SECRET: 'auth-proxy-test-secret-0123456789abc',
    SESSION_MAX_AGE_SECONDS: 3600,
    SESSION_REFRESH_SKEW_SECONDS: 60,
    // @end-module:auth
  },
}));

vi.mock('./api-client.server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./api-client.server')>();
  return { ...actual, apiPost: vi.fn() };
});

import { apiPost } from './api-client.server';
import { authProxy } from './auth-proxy';
import { decryptSession, encryptSession, type SessionPayload } from './session';

vi.mock('./session', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./session')>();
  return { ...actual, decryptSession: vi.fn(actual.decryptSession) };
});

const apiPostMock = vi.mocked(apiPost);
const decryptSpy = vi.mocked(decryptSession);

const PAIR: TokenPair = {
  accessToken: 'fresh-access-token',
  refreshToken: 'fresh-refresh-token-0123456789',
  expiresIn: 900,
};

interface Deferred {
  promise: Promise<TokenPair>;
  resolve: (value: TokenPair) => void;
}

function deferred(): Deferred {
  let resolve: (value: TokenPair) => void = () => undefined;
  const promise = new Promise<TokenPair>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

async function nearExpirySession(refreshToken: string): Promise<Headers> {
  const value = await encryptSession({
    accessToken: 'old-access-token',
    refreshToken,
    accessExp: Math.floor(Date.now() / 1000) + 30, // inside the 60 s skew
  });
  return new Headers({ cookie: `session=${value}` });
}

function dashboardRequest(): NextRequest {
  return new NextRequest('http://localhost:3000/dashboard');
}

beforeEach(() => {
  apiPostMock.mockReset();
  decryptSpy.mockClear();
});

describe('authProxy refresh dedupe (FR-2.8)', () => {
  it('two concurrent calls with the same session refresh once and both set the cookie', async () => {
    const gate = deferred();
    apiPostMock.mockReturnValue(gate.promise);

    const headersA = await nearExpirySession('shared-refresh-token');
    const headersB = await nearExpirySession('shared-refresh-token');
    const setCookiesA: string[] = [];
    const setCookiesB: string[] = [];

    const first = authProxy(dashboardRequest(), headersA, setCookiesA);
    const second = authProxy(dashboardRequest(), headersB, setCookiesB);
    // Wait until both callers have decrypted their session, so both reach the in-flight map.
    await vi.waitFor(() => {
      expect(decryptSpy).toHaveBeenCalledTimes(2);
    });
    await Promise.all(
      decryptSpy.mock.results.map((r) => r.value as Promise<SessionPayload | null>),
    );
    gate.resolve(PAIR);

    await expect(first).resolves.toBeNull();
    await expect(second).resolves.toBeNull();
    expect(apiPostMock).toHaveBeenCalledTimes(1);
    expect(setCookiesA).toHaveLength(1);
    expect(setCookiesB).toHaveLength(1);
    expect(setCookiesA[0]?.startsWith('session=')).toBe(true);
    expect(setCookiesB[0]?.startsWith('session=')).toBe(true);
  });

  it('clears the in-flight entry after the refresh settles', async () => {
    apiPostMock.mockResolvedValue(PAIR);

    await authProxy(dashboardRequest(), await nearExpirySession('second-call-token'), []);
    await authProxy(dashboardRequest(), await nearExpirySession('second-call-token'), []);

    expect(apiPostMock).toHaveBeenCalledTimes(2);
  });
});
