import 'ts-node/register';
import { randomUUID } from 'node:crypto';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import type { Knex } from 'knex';
import knexFactory from 'knex';
import { runModuleMigrations } from '../../../shared/migrations/run-migrations';
import { InsufficientStockError } from '../domain/insufficient-stock.error';
import { KnexInventoryRepository } from './inventory.repository';

jest.setTimeout(300_000);

const VARIANT_ID = 'variant-atomic-stock';

describe('KnexInventoryRepository atomic stock reservation', () => {
  let postgres: StartedPostgreSqlContainer;
  let knex: Knex;
  let repository: KnexInventoryRepository;

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('ecom')
      .withUsername('integration-user')
      .withPassword('integration-password')
      .withStartupTimeout(180_000)
      .start();
    knex = knexFactory({
      client: 'pg',
      connection: postgres.getConnectionUri(),
    });
    await runModuleMigrations(knex);
    repository = new KnexInventoryRepository(knex);
  });

  afterAll(async () => {
    await knex?.destroy();
    await postgres?.stop();
  });

  beforeEach(async () => {
    await knex.raw(
      'TRUNCATE TABLE inventory.reservations, inventory.stock_items CASCADE',
    );
    await knex
      .withSchema('inventory')
      .table('stock_items')
      .insert({ variant_id: VARIANT_ID, on_hand: 5, reserved_quantity: 0 });
  });

  it('lets only one of two concurrent reservations win', async () => {
    const firstOrderId = randomUUID();
    const secondOrderId = randomUUID();
    const items = [{ variantId: VARIANT_ID, qty: 3 }];

    const results = await Promise.allSettled([
      repository.reserve(firstOrderId, items),
      repository.reserve(secondOrderId, items),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );
    const rejection = results.find(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejection?.reason).toBeInstanceOf(InsufficientStockError);

    const stock = await knex
      .withSchema('inventory')
      .table('stock_items')
      .select('on_hand', 'reserved_quantity')
      .where('variant_id', VARIANT_ID)
      .first();
    expect(stock).toEqual({ on_hand: 5, reserved_quantity: 3 });

    const reservations = await knex
      .withSchema('inventory')
      .table('reservations')
      .select('order_id', 'quantity', 'status')
      .where('variant_id', VARIANT_ID);
    expect(reservations).toHaveLength(1);
    const reservation = reservations.at(0);
    expect(reservation).toMatchObject({ quantity: 3, status: 'reserved' });

    const winningOrderId = reservation?.order_id;
    expect(winningOrderId).toBeDefined();
    expect([firstOrderId, secondOrderId]).toContain(winningOrderId);
    if (!winningOrderId) {
      throw new Error('Expected a winning reservation');
    }

    await repository.release(winningOrderId);

    const releasedStock = await knex
      .withSchema('inventory')
      .table('stock_items')
      .select('on_hand', 'reserved_quantity')
      .where('variant_id', VARIANT_ID)
      .first();
    expect(releasedStock).toEqual({ on_hand: 5, reserved_quantity: 0 });

    const releasedReservation = await knex
      .withSchema('inventory')
      .table('reservations')
      .select('status')
      .where('variant_id', VARIANT_ID)
      .first();
    expect(releasedReservation?.status).toBe('released');
  });

  it('rejects a reservation larger than available stock', async () => {
    await expect(
      repository.reserve(randomUUID(), [{ variantId: VARIANT_ID, qty: 6 }]),
    ).rejects.toBeInstanceOf(InsufficientStockError);

    const stock = await knex
      .withSchema('inventory')
      .table('stock_items')
      .select('reserved_quantity')
      .where('variant_id', VARIANT_ID)
      .first();
    expect(stock?.reserved_quantity).toBe(0);
  });
});
