import mongoose, { Types, type Connection, type Model } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startMemoryMongo } from '../../../infra/database/mongo/testing/mongo-memory';
import { runAuthRepositoryContract } from '../testing/auth-repositories.contract';
import { MongoSessionsRepository } from './mongo-sessions.repository';
import { MongoUsersRepository } from './mongo-users.repository';
import { getSessionModel } from './session.schema';
import { getUserModel } from './user.schema';

// Same pattern as the M04 suite: real in-memory MongoDB, indexes synced before
// the cases run so the unique constraints are enforced (AC-M04.3 parity).
runAuthRepositoryContract('mongo', async () => {
  const { uri, stop } = await startMemoryMongo();
  const connection: Connection = await mongoose.createConnection(uri).asPromise();
  await Promise.all([
    getUserModel(connection).syncIndexes(),
    getSessionModel(connection).syncIndexes(),
  ]);
  const users = new MongoUsersRepository(connection);
  const sessions = new MongoSessionsRepository(connection);
  return {
    users,
    sessions,
    cleanup: async () => {
      await connection.close();
      await stop();
    },
  };
});

// The raw-collection counterpart of the schema rules from PRD §7: timestamps
// and the roles default live in the STORED document (the entities stay as the
// port defines them, mirroring the Postgres adapter where timestamps are
// DB-only).
describe('mongo auth data model (PRD §7)', () => {
  let connection: Connection;
  let stop: () => Promise<void>;
  let users: MongoUsersRepository;
  let sessions: MongoSessionsRepository;

  beforeAll(async () => {
    const memory = await startMemoryMongo();
    stop = memory.stop;
    connection = await mongoose.createConnection(memory.uri).asPromise();
    users = new MongoUsersRepository(connection);
    sessions = new MongoSessionsRepository(connection);
  });

  afterAll(async () => {
    await connection.close();
    await stop();
  });

  /** Reads the raw driver document (bypasses the entity mapping). */
  async function raw<T extends { _id: unknown }>(
    model: Model<T>,
    id: string,
  ): Promise<Record<string, unknown>> {
    const doc = await model.collection.findOne({ _id: new Types.ObjectId(id) });
    expect(doc).not.toBeNull();
    return doc as unknown as Record<string, unknown>;
  }

  it('stores createdAt and updatedAt dates for a created user', async () => {
    const created = await users.create({
      email: 'data-model@example.com',
      passwordHash: '$argon2id$v=19$m=64,t=1,p=1$test-hash',
      roles: ['user'],
      status: 'active',
      failedLoginCount: 0,
      lockedUntil: null,
    });
    const stored = await raw(getUserModel(connection), created.id);
    expect(stored.createdAt).toBeInstanceOf(Date);
    expect(stored.updatedAt).toBeInstanceOf(Date);
  });

  it('defaults roles to ["user"] for a user inserted without roles', async () => {
    const doc = await getUserModel(connection).create({
      email: 'no-roles@example.com',
      passwordHash: '$argon2id$v=19$m=64,t=1,p=1$test-hash',
      status: 'active',
    });
    const stored = await raw(getUserModel(connection), String(doc._id));
    expect(stored.roles).toEqual(['user']);
  });

  it('stores createdAt (only) for a created session', async () => {
    const user = await users.create({
      email: 'session-owner@example.com',
      passwordHash: '$argon2id$v=19$m=64,t=1,p=1$test-hash',
      roles: ['user'],
      status: 'active',
      failedLoginCount: 0,
      lockedUntil: null,
    });
    const session = await sessions.create({
      userId: user.id,
      familyId: 'family-1',
      tokenHash: 'data-model-token-hash',
      expiresAt: new Date('2026-12-11T12:00:00.000Z'),
      familyExpiresAt: new Date('2027-01-03T12:00:00.000Z'),
      revokedAt: null,
      replacedBy: null,
      previousTokenHash: null,
      retiredTokenHashes: [],
      rotatedAt: null,
      ip: null,
      userAgent: null,
    });
    const stored = await raw(getSessionModel(connection), session.id);
    expect(stored.createdAt).toBeInstanceOf(Date);
    expect(stored.updatedAt).toBeUndefined();
  });
});
