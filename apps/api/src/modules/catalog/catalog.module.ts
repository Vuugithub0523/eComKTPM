import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { createClient } from 'redis';
import type { RedisClientType } from 'redis';
import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { KNEX } from '../../shared/database/database.module';
import { OutboxWriter } from '../../shared/messaging/outbox/outbox-writer';
import { StructuredLogger } from '../../shared/logger/structured-logger';
import {
  CloneProductHandler,
  CreateCategoryHandler,
  CreateBundleHandler,
  CreateProductHandler,
  DeleteCategoryHandler,
  DeleteProductHandler,
  GetBundleHandler,
  GetProductHandler,
  ListCategoriesHandler,
  ListProductsHandler,
  UpdateCategoryHandler,
  UpdateProductHandler,
} from './application/catalog.handlers';
import {
  CATALOG_PORT,
  CATALOG_CLOCK,
  CATALOG_REDIS,
  CATALOG_VARIANT_CACHE,
  CATALOG_EVENT_OUTBOX,
  CATALOG_ID_GENERATOR,
  CATALOG_REPOSITORY,
  CATALOG_UNIT_OF_WORK,
} from './application/catalog.tokens';
import { KnexCatalogEventOutbox } from './infrastructure/catalog-event-outbox';
import { KnexCatalogRepository } from './infrastructure/catalog.repository';
import { KnexCatalogUnitOfWork } from './infrastructure/catalog.unit-of-work';
import { CachingCatalogProxy } from './infrastructure/caching-catalog.proxy';
import { CatalogRedisLifecycle } from './infrastructure/catalog-redis.lifecycle';
import { CatalogController } from './presentation/catalog.controller';

const handlers = [
  CreateProductHandler,
  CloneProductHandler,
  CreateBundleHandler,
  UpdateProductHandler,
  DeleteProductHandler,
  CreateCategoryHandler,
  UpdateCategoryHandler,
  DeleteCategoryHandler,
  GetProductHandler,
  GetBundleHandler,
  ListProductsHandler,
  ListCategoriesHandler,
];

@Module({
  imports: [CqrsModule],
  controllers: [CatalogController],
  providers: [
    ...handlers,
    CatalogRedisLifecycle,
    {
      provide: CATALOG_REPOSITORY,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexCatalogRepository(knex),
    },
    {
      provide: CATALOG_REDIS,
      inject: [ConfigService, StructuredLogger],
      useFactory: async (
        config: ConfigService,
        logger: StructuredLogger,
      ): Promise<RedisClientType> => {
        const client = createClient({
          url: config.getOrThrow<string>('REDIS_URL'),
        });
        client.on('error', (error) =>
          logger.error('Catalog Redis connection error', error),
        );
        await client.connect();
        return client;
      },
    },
    {
      provide: CachingCatalogProxy,
      inject: [CATALOG_REPOSITORY, CATALOG_REDIS, StructuredLogger],
      useFactory: (
        repository: KnexCatalogRepository,
        redis: RedisClientType,
        logger: StructuredLogger,
      ) => new CachingCatalogProxy(repository, redis, logger, 60),
    },
    {
      provide: CATALOG_PORT,
      useExisting: CachingCatalogProxy,
    },
    {
      provide: CATALOG_VARIANT_CACHE,
      useExisting: CachingCatalogProxy,
    },
    {
      provide: CATALOG_UNIT_OF_WORK,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexCatalogUnitOfWork(knex),
    },
    {
      provide: CATALOG_EVENT_OUTBOX,
      useFactory: () => new KnexCatalogEventOutbox(new OutboxWriter()),
    },
    { provide: CATALOG_ID_GENERATOR, useValue: randomUUID },
    { provide: CATALOG_CLOCK, useValue: () => new Date() },
  ],
  exports: [CATALOG_PORT],
})
export class CatalogModule {}
