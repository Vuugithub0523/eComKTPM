import 'ts-node/register';
import { randomUUID } from 'node:crypto';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import knexFactory, { type Knex } from 'knex';
import { runModuleMigrations } from '../src/shared/migrations/run-migrations';
import { RegisterUserCommand } from '../src/modules/identity/application/commands/register-user.command';
import { RegisterUserHandler } from '../src/modules/identity/application/commands/register-user.handler';
import type { IdentityEventOutbox } from '../src/modules/identity/application/ports/identity-event-outbox';
import { EmailAlreadyRegisteredError } from '../src/modules/identity/domain/errors';
import { KnexIdentityEventOutbox } from '../src/modules/identity/infrastructure/identity-event-outbox';
import { KnexIdentityUnitOfWork } from '../src/modules/identity/infrastructure/knex-identity-unit-of-work';
import { KnexUserRepository } from '../src/modules/identity/infrastructure/knex-user.repository';
import { ScryptPasswordHasher } from '../src/modules/identity/infrastructure/scrypt-password-hasher';
import { SystemClock } from '../src/modules/identity/infrastructure/system-clock';
import { FakePasswordHasher } from '../src/modules/identity/testing/fake-password-hasher';

jest.setTimeout(300_000);

const createId = (): string => randomUUID();

describe('Identity registration persistence contract', () => {
  let postgres: StartedPostgreSqlContainer;
  let knex: Knex;
  let users: KnexUserRepository;
  let unitOfWork: KnexIdentityUnitOfWork;
  let outbox: KnexIdentityEventOutbox;
  let clock: SystemClock;

  const buildHandler = (
    hasher = new FakePasswordHasher(),
    eventOutbox: IdentityEventOutbox<Knex.Transaction> = outbox,
  ) =>
    new RegisterUserHandler(
      hasher,
      users,
      unitOfWork,
      eventOutbox,
      clock,
      createId,
    );

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('ecom')
      .withUsername('identity-test')
      .withPassword('identity-test-password')
      .withStartupTimeout(180_000)
      .start();
    knex = knexFactory({
      client: 'pg',
      connection: postgres.getConnectionUri(),
      pool: { min: 0, max: 20 },
    });
    await runModuleMigrations(knex);

    users = new KnexUserRepository(knex);
    unitOfWork = new KnexIdentityUnitOfWork(knex);
    outbox = new KnexIdentityEventOutbox();
    clock = new SystemClock();
  });

  afterAll(async () => {
    await knex?.destroy();
    await postgres?.stop();
  });

  beforeEach(async () => {
    await knex.raw(
      'TRUNCATE TABLE identity.refresh_tokens, identity.users, identity.outbox, identity.processed_events, identity.revoked_tokens CASCADE',
    );
  });

  it('T01: stores one user and one UserRegistered event with a scrypt hash', async () => {
    const handler = buildHandler(new ScryptPasswordHasher());

    const result = await handler.execute(
      new RegisterUserCommand('  New.Customer@Example.com ', 'password1'),
    );

    expect(result.email).toBe('new.customer@example.com');
    const rows = await knex.withSchema('identity').table('users');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: result.id,
      email: 'new.customer@example.com',
      role_name: 'CUSTOMER',
      status: 'ACTIVE',
    });
    expect(rows[0]?.password_hash).toMatch(/^scrypt\$32768\$8\$3\$/);

    const events = await knex
      .withSchema('identity')
      .table('outbox')
      .select('event_type', 'payload');
    expect(events).toHaveLength(1);
    expect(events[0]?.event_type).toBe('UserRegistered');
    const payload =
      typeof events[0]?.payload === 'string'
        ? JSON.parse(events[0].payload as string)
        : events[0]?.payload;
    expect(payload).toMatchObject({
      userId: result.id,
      email: 'new.customer@example.com',
      initialTier: 3,
    });
  });

  it('T02: treats email as case-insensitive on the second registration', async () => {
    const handler = buildHandler();

    await handler.execute(new RegisterUserCommand('A@x.com', 'password1'));
    await expect(
      handler.execute(new RegisterUserCommand('a@x.com', 'password1')),
    ).rejects.toBeInstanceOf(EmailAlreadyRegisteredError);

    const rows = await knex.withSchema('identity').table('users');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.email).toBe('a@x.com');
  });

  it('T03: exactly one of ten concurrent registrations succeeds', async () => {
    const handler = buildHandler();

    const outcomes = await Promise.allSettled(
      Array.from({ length: 10 }, () =>
        handler.execute(
          new RegisterUserCommand('race@example.com', 'password1'),
        ),
      ),
    );

    const fulfilled = outcomes.filter(
      (outcome) => outcome.status === 'fulfilled',
    );
    const rejected = outcomes.filter(
      (outcome): outcome is PromiseRejectedResult =>
        outcome.status === 'rejected',
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(9);
    for (const outcome of rejected) {
      expect(outcome.reason).toBeInstanceOf(EmailAlreadyRegisteredError);
    }

    const rows = await knex.withSchema('identity').table('users');
    expect(rows).toHaveLength(1);
  });

  it('T04: rolls the user back when the outbox write fails', async () => {
    const failingOutbox: IdentityEventOutbox<Knex.Transaction> = {
      append: async () => {
        throw new Error('outbox unavailable');
      },
    };
    const handler = buildHandler(new FakePasswordHasher(), failingOutbox);

    await expect(
      handler.execute(
        new RegisterUserCommand('rollback@example.com', 'password1'),
      ),
    ).rejects.toThrow('outbox unavailable');

    const rows = await knex.withSchema('identity').table('users');
    const events = await knex.withSchema('identity').table('outbox');
    expect(rows).toHaveLength(0);
    expect(events).toHaveLength(0);
  });
});
