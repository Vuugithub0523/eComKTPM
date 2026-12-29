import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { KNEX } from '../../shared/database/database.module';
import { OutboxWriter } from '../../shared/messaging/outbox/outbox-writer';
import {
  CreateCategoryHandler,
  CreateProductHandler,
  DeleteCategoryHandler,
  DeleteProductHandler,
  GetProductHandler,
  ListCategoriesHandler,
  ListProductsHandler,
  UpdateCategoryHandler,
  UpdateProductHandler,
} from './application/catalog.handlers';
import {
  CATALOG_PORT,
  CATALOG_CLOCK,
  CATALOG_EVENT_OUTBOX,
  CATALOG_ID_GENERATOR,
  CATALOG_REPOSITORY,
  CATALOG_UNIT_OF_WORK,
} from './application/catalog.tokens';
import { KnexCatalogEventOutbox } from './infrastructure/catalog-event-outbox';
import { KnexCatalogRepository } from './infrastructure/catalog.repository';
import { KnexCatalogUnitOfWork } from './infrastructure/catalog.unit-of-work';
import { CatalogController } from './presentation/catalog.controller';

const handlers = [
  CreateProductHandler,
  UpdateProductHandler,
  DeleteProductHandler,
  CreateCategoryHandler,
  UpdateCategoryHandler,
  DeleteCategoryHandler,
  GetProductHandler,
  ListProductsHandler,
  ListCategoriesHandler,
];

@Module({
  imports: [CqrsModule],
  controllers: [CatalogController],
  providers: [
    ...handlers,
    {
      provide: CATALOG_REPOSITORY,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexCatalogRepository(knex),
    },
    {
      provide: CATALOG_PORT,
      inject: [CATALOG_REPOSITORY],
      useFactory: (repository: KnexCatalogRepository) => repository,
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
