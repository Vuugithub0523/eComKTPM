import { Module } from '@nestjs/common';
import type { Knex } from 'knex';
import { KNEX } from '../../shared/database/database.module';
import { AttributePool } from './domain/attribute-pool';
import { ProductCommandService } from './application/commands/product-command.service';
import { CategoryCommandService } from './application/commands/category-command.service';
import { CatalogPortAdapter } from './infrastructure/catalog-port.adapter';
import {
  KnexCatalogRepository,
  KnexCategoryRepository,
} from './infrastructure/knex-catalog.repository';
import { KnexCatalogUnitOfWork } from './infrastructure/knex-catalog-unit-of-work';
import { KnexCatalogEventOutbox } from './infrastructure/knex-catalog-event-outbox';
import { CatalogController } from './presentation/catalog.controller';
import {
  CATALOG_ATTRIBUTE_POOL,
  CATALOG_CATEGORY_COMMANDS,
  CATALOG_CATEGORY_REPOSITORY,
  CATALOG_EVENT_OUTBOX,
  CATALOG_PORT,
  CATALOG_PRODUCT_COMMANDS,
  CATALOG_PRODUCT_REPOSITORY,
  CATALOG_UNIT_OF_WORK,
} from './catalog.tokens';

@Module({
  controllers: [CatalogController],
  providers: [
    {
      provide: CATALOG_PRODUCT_REPOSITORY,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexCatalogRepository(knex),
    },
    {
      provide: CATALOG_CATEGORY_REPOSITORY,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexCategoryRepository(knex),
    },
    {
      provide: CATALOG_UNIT_OF_WORK,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexCatalogUnitOfWork(knex),
    },
    {
      provide: CATALOG_EVENT_OUTBOX,
      useFactory: () => new KnexCatalogEventOutbox(),
    },
    { provide: CATALOG_ATTRIBUTE_POOL, useFactory: () => new AttributePool() },
    {
      provide: CATALOG_PRODUCT_COMMANDS,
      inject: [
        CATALOG_PRODUCT_REPOSITORY,
        CATALOG_CATEGORY_REPOSITORY,
        CATALOG_UNIT_OF_WORK,
        CATALOG_EVENT_OUTBOX,
        CATALOG_ATTRIBUTE_POOL,
      ],
      useFactory: (
        products: KnexCatalogRepository,
        categories: KnexCategoryRepository,
        unitOfWork: KnexCatalogUnitOfWork,
        outbox: KnexCatalogEventOutbox,
        attributes: AttributePool,
      ) =>
        new ProductCommandService(
          products,
          categories,
          unitOfWork,
          outbox,
          attributes,
          { now: () => new Date().toISOString() },
        ),
    },
    {
      provide: CATALOG_CATEGORY_COMMANDS,
      inject: [CATALOG_CATEGORY_REPOSITORY, CATALOG_UNIT_OF_WORK],
      useFactory: (
        categories: KnexCategoryRepository,
        unitOfWork: KnexCatalogUnitOfWork,
      ) =>
        new CategoryCommandService(categories, unitOfWork, {
          now: () => new Date().toISOString(),
        }),
    },
    { provide: CATALOG_PORT, useClass: CatalogPortAdapter },
  ],
  exports: [CATALOG_PORT],
})
export class CatalogModule {}
