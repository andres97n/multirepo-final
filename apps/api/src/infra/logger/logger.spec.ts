import { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Writable } from 'node:stream';
import { pino } from 'pino';
import { pinoHttp } from 'pino-http';
import { describe, expect, it } from 'vitest';
import type { AppConfig } from '../../config/env.schema';
import type { Logger } from 'nestjs-pino';
import { buildPinoHttpOptions, LoggerModule, redactConfig } from './logger.module';

// Core fields only: module fragments (db-*) are optional per build.
const baseConfig = {
  NODE_ENV: 'production',
  PORT: 3001,
  TRUST_PROXY: 0,
  CORS_ORIGIN: ['https://example.com'],
  THROTTLE_TTL_MS: 60000,
  THROTTLE_LIMIT: 100,
  LOG_LEVEL: 'info',
  API_DOCS_ENABLED: false,
} as AppConfig;

function capture(): { stream: Writable; lines: string[] } {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(String(chunk));
      callback();
    },
  });
  return { stream, lines };
}

describe('pino redaction (AC-M03.9)', () => {
  it('redacts authorization, cookie, password and token fields', () => {
    const { stream, lines } = capture();
    const logger = pino({ level: 'info', redact: redactConfig }, stream);

    logger.info(
      {
        req: {
          headers: {
            authorization: 'Bearer secret-token-value',
            cookie: 'session=super-secret-session',
          },
        },
        res: { headers: { 'set-cookie': 'sid=set-cookie-secret' } },
        credentials: {
          password: 'hunter2-password',
          token: 'top-secret-token',
          refreshToken: 'refresh-secret',
          accessToken: 'access-secret',
        },
        nested: { password: 'nested-secret' },
      },
      'redaction check',
    );

    const line = lines.join('');
    expect(line).toContain('[REDACTED]');
    expect(line).not.toContain('secret-token-value');
    expect(line).not.toContain('super-secret-session');
    expect(line).not.toContain('set-cookie-secret');
    expect(line).not.toContain('hunter2-password');
    expect(line).not.toContain('top-secret-token');
    expect(line).not.toContain('refresh-secret');
    expect(line).not.toContain('access-secret');
    expect(line).not.toContain('nested-secret');
  });
});

describe('pino redaction (M4 extended paths)', () => {
  function logged(obj: Record<string, unknown>): Record<string, unknown> {
    const { stream, lines } = capture();
    const logger = pino({ level: 'info', redact: redactConfig }, stream);
    logger.info(obj, 'redaction check');
    return JSON.parse(lines.join('')) as Record<string, unknown>;
  }

  it('redacts a top-level password', () => {
    const line = logged({ password: 'top-level-password' });
    expect(line.password).toBe('[REDACTED]');
    expect(JSON.stringify(line)).not.toContain('top-level-password');
  });

  it('redacts depth-1 passwordHash and tokenHash', () => {
    const user = logged({ user: { passwordHash: 'hash-a' } });
    expect((user.user as Record<string, unknown>).passwordHash).toBe('[REDACTED]');
    const session = logged({ session: { tokenHash: 'hash-b' } });
    expect((session.session as Record<string, unknown>).tokenHash).toBe('[REDACTED]');
  });

  it('redacts depth-2 password and refreshToken (body.user.*)', () => {
    const line = logged({
      body: { user: { password: 'deep-password', refreshToken: 'deep-refresh' } },
    });
    const body = line.body as { user: Record<string, unknown> };
    expect(body.user.password).toBe('[REDACTED]');
    expect(body.user.refreshToken).toBe('[REDACTED]');
    expect(JSON.stringify(line)).not.toContain('deep-password');
    expect(JSON.stringify(line)).not.toContain('deep-refresh');
  });

  it('redacts top-level token, refreshToken, accessToken, passwordHash and tokenHash', () => {
    const line = logged({
      token: 't-1',
      refreshToken: 't-2',
      accessToken: 't-3',
      passwordHash: 't-4',
      tokenHash: 't-5',
    });
    for (const key of ['token', 'refreshToken', 'accessToken', 'passwordHash', 'tokenHash']) {
      expect(line[key], key).toBe('[REDACTED]');
    }
    expect(JSON.stringify(line)).not.toMatch(/t-[1-5]/);
  });

  it('redacts secret and connection-uri env keys at depth 1', () => {
    const line = logged({
      env: {
        JWT_ACCESS_SECRET: 'secret-value-1',
        SESSION_SECRET: 'secret-value-2',
        MONGO_URI: 'mongodb://user:pass@host:27017/db',
        DATABASE_URL: 'postgres://user:pass@host:5432/db',
      },
    });
    const env = line.env as Record<string, unknown>;
    for (const key of ['JWT_ACCESS_SECRET', 'SESSION_SECRET', 'MONGO_URI', 'DATABASE_URL']) {
      expect(env[key], key).toBe('[REDACTED]');
    }
    expect(JSON.stringify(line)).not.toContain('secret-value-1');
    expect(JSON.stringify(line)).not.toContain('user:pass@');
  });

  it('redacts req.headers["x-api-key"]', () => {
    const line = logged({ req: { headers: { 'x-api-key': 'api-key-secret' } } });
    const headers = (line.req as { headers: Record<string, unknown> }).headers;
    expect(headers['x-api-key']).toBe('[REDACTED]');
    expect(JSON.stringify(line)).not.toContain('api-key-secret');
  });
});

describe('request log JSON shape (AC-M03.14)', () => {
  it('emits single-line JSON with level, time, requestId, req, res and responseTime', () => {
    const { stream, lines } = capture();
    const options = buildPinoHttpOptions(baseConfig, stream);
    const httpLogger = pinoHttp(options);

    const req = {
      id: 'req-123',
      method: 'GET',
      url: '/api/v1/health/live',
      headers: { authorization: 'Bearer secret-token-value' },
      readableAborted: false,
    } as unknown as IncomingMessage;

    const res = Object.assign(new EventEmitter(), {
      statusCode: 200,
      headersSent: true,
      writableEnded: true,
    }) as unknown as ServerResponse;

    httpLogger(req, res, () => {});
    res.emit('finish');

    const line = JSON.parse(lines.join('')) as Record<string, unknown>;
    expect(line.level).toBe(30);
    expect(typeof line.time).toBe('number');
    expect(line.requestId).toBe('req-123');
    expect(line.req).toEqual({ id: 'req-123', method: 'GET', url: '/api/v1/health/live' });
    expect(line.res).toEqual({ statusCode: 200 });
    expect(typeof line.responseTime).toBe('number');
    // Headers are stripped by the minimal req serializer, not merely redacted.
    expect(JSON.stringify(line)).not.toContain('secret-token-value');
  });
});

describe('userId in request logs (AC-M06.15)', () => {
  function requestLine(req: Record<string, unknown>): Record<string, unknown> {
    const { stream, lines } = capture();
    const options = buildPinoHttpOptions(baseConfig, stream);
    const httpLogger = pinoHttp(options);
    const res = Object.assign(new EventEmitter(), {
      statusCode: 200,
      headersSent: true,
      writableEnded: true,
    }) as unknown as ServerResponse;
    httpLogger(req as unknown as IncomingMessage, res, () => {});
    res.emit('finish');
    return JSON.parse(lines.join('')) as Record<string, unknown>;
  }

  it('adds userId when the auth guard attached req.user', () => {
    const line = requestLine({
      id: 'req-9',
      method: 'GET',
      url: '/api/v1/auth/me',
      user: { id: 'user-42', roles: ['user'], sid: 'session-9' },
    });
    expect(line.userId).toBe('user-42');
    expect(line.requestId).toBe('req-9');
    // Only the id crosses over — never roles, sid, headers or the token.
    expect(JSON.stringify(line)).not.toContain('session-9');
  });

  it('omits userId for anonymous requests', () => {
    const line = requestLine({ id: 'req-8', method: 'GET', url: '/api/v1/health/live' });
    expect(line).not.toHaveProperty('userId');
  });
});

describe('LoggerModule shutdown hooks', () => {
  it('logs the shutdown signal (AC-M12.4)', () => {
    const messages: string[] = [];
    const logger = { log: (message: string) => messages.push(message) } as unknown as Logger;
    const module = new LoggerModule(logger);

    module.beforeApplicationShutdown('SIGTERM');

    expect(messages).toEqual(['shutting down (SIGTERM)']);
  });
});
