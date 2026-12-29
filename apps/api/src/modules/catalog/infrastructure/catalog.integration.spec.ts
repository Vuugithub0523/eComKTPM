import 'ts-node/register';
import { randomUUID } from 'node:crypto';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import type { Knex } from 'knex';
import knexFactory from 'knex';
import { runModuleMigrations } from '../../../shared/migrations/run-migrations';
import { OutboxWriter } from '../../../shared/messaging/outbox/outbox-writer';
import {
  CreateCategoryHandler,
  CreateProductHandler,
  DeleteProductHandler,
  UpdateProductHandler,
} from '../application/catalog.handlers';
import type { CatalogEventOutbox } from '../application/catalog.ports';
import {
  CreateCategoryCommand,
  CreateProductCommand,
  DeleteProductCommand,
  UpdateProductCommand,
} from '../application/catalog.commands';
import { KnexCatalogEventOutbox } from './catalog-event-outbox';
import { KnexCatalogRepository } from './catalog.repository';
import { KnexCatalogUnitOfWork } from './catalog.unit-of-work';

jest.setTimeout(300_000);

describe('Catalog persistence and transactional outbox', () => {
  let postgres: StartedPostgreSqlContainer;
  let knex: Knex;
  let repository: KnexCatalogRepository;
  let unitOfWork: KnexCatalogUnitOfWork;
  let outbox: KnexCatalogEventOutbox;
  const categoryId = 'c0ffee00-0000-4000-8000-000000000001';

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('ecom')
      .withUsername('catalog-test')
      .withPassword('catalog-test-password')
      .withStartupTimeout(180_000)
      .start();
    knex = knexFactory({
      client: 'pg',
      connection: postgres.getConnectionUri(),
    });
    await runModuleMigrations(knex);
    repository = new KnexCatalogRepository(knex);
    unitOfWork = new KnexCatalogUnitOfWork(knex);
    outbox = new KnexCatalogEventOutbox(new OutboxWriter());
  });

  afterAll(async () => {
    await knex?.destroy();
    await postgres?.stop();
  });

  beforeEach(async () => {
    await knex.raw(
      'TRUNCATE TABLE catalog.outbox, catalog.variants, catalog.products, catalog.categories CASCADE',
    );
    await new CreateCategoryHandler(
      repository,
      unitOfWork,
      () => categoryId,
    ).execute(new CreateCategoryCommand('Clothing', 'clothing'));
  });

  it('writes product and events atomically, supports updates and soft deletion', async () => {
    const ids = [
      'c0ffee00-0000-4000-8000-000000000002',
      'c0ffee00-0000-4000-8000-000000000003',
      'c0ffee00-0000-4000-8000-000000000004',
      randomUUID(),
      randomUUID(),
    ];
    const createId = () => ids.shift() ?? randomUUID();
    const create = new CreateProductHandler(
      repository,
      unitOfWork,
      outbox,
      createId,
      () => new Date('2026-01-01T00:00:00.000Z'),
    );
    const product = await create.execute(
      new CreateProductCommand({
        name: 'Tee',
        categoryId,
        brand: 'Brand',
        variants: [{ sku: 'TEE-S', name: 'Small', price: 10 }],
      }),
    );
    const createdVariant = product.variants[0];
    if (!createdVariant) {
      throw new Error('Expected the product to include a variant');
    }

    const update = new UpdateProductHandler(
      repository,
      unitOfWork,
      { invalidateVariantIds: jest.fn().mockResolvedValue(undefined) },
      outbox,
      randomUUID,
      () => new Date('2026-01-02T00:00:00.000Z'),
    );
    await update.execute(
      new UpdateProductCommand(product.id, {
        variants: [
          {
            variantId: createdVariant.variantId,
            sku: 'TEE-S',
            name: 'Small',
            price: 12,
          },
        ],
      }),
    );

    const deleteProduct = new DeleteProductHandler(
      repository,
      unitOfWork,
      { invalidateVariantIds: jest.fn().mockResolvedValue(undefined) },
      () => new Date('2026-01-03T00:00:00.000Z'),
    );
    await deleteProduct.execute(new DeleteProductCommand(product.id));

    const stored = await repository.findProduct(product.id);
    expect(stored?.version).toBe(3);
    expect(stored?.deletedAt).toEqual(new Date('2026-01-03T00:00:00.000Z'));
    expect(await repository.getVariants([createdVariant.variantId])).toEqual(
      [],
    );
    const events = await knex
      .withSchema('catalog')
      .table('outbox')
      .select('event_type')
      .orderBy('occurred_at', 'asc');
    expect(events.map((event) => event.event_type)).toEqual(
      expect.arrayContaining([
        'ProductCreated',
        'ProductUpdated',
        'PriceChanged',
      ]),
    );
    expect(events).toHaveLength(3);
  });

  it('rolls back product persistence when appending the outbox event fails', async () => {
    const failingOutbox: CatalogEventOutbox<Knex.Transaction> = {
      append: async () => {
        throw new Error('Outbox unavailable');
      },
    };
    const create = new CreateProductHandler(
      repository,
      unitOfWork,
      failingOutbox,
      randomUUID,
      () => new Date('2026-01-01T00:00:00.000Z'),
    );

    await expect(
      create.execute(
        new CreateProductCommand({
          name: 'Tee',
          categoryId,
          brand: 'Brand',
          variants: [{ sku: 'TEE-ROLLBACK', name: 'Small', price: 10 }],
        }),
      ),
    ).rejects.toThrow('Outbox unavailable');

    const products = await knex
      .withSchema('catalog')
      .table('products')
      .select('id');
    expect(products).toHaveLength(0);
  });
});
