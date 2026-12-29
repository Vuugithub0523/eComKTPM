import { Global, Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import type { Knex } from 'knex';
import { KNEX } from '../../shared/database/database.module';
import { CatalogModule, CATALOG_PORT, type CatalogPort } from '../catalog';
import { DEFAULT_PRICING_POLICY } from './application/pricing.policy';
import { PricingService } from './application/pricing.service';
import {
  CalculatePriceHandler,
  CreateVoucherHandler,
  ListVouchersHandler,
  UpdateVoucherHandler,
} from './application/pricing.handlers';
import { PricingEventsHandler } from './application/pricing-events.handler';
import {
  PRICING_CATALOG,
  PRICING_EVENT_HANDLER,
  PRICING_PORT,
  PRICING_POLICY,
  PRICING_REPOSITORY,
  PRICING_SHIPPING,
  PRICING_UNIT_OF_WORK,
} from './application/pricing.tokens';
import { ConfiguredShippingPort } from './infrastructure/configured-shipping.port';
import { PricingEventsConsumer } from './infrastructure/pricing-events.consumer';
import { KnexPricingRepository } from './infrastructure/pricing.repository';
import { KnexPricingUnitOfWork } from './infrastructure/pricing.unit-of-work';
import { PricingController } from './presentation/pricing.controller';

const handlers = [
  CalculatePriceHandler,
  ListVouchersHandler,
  CreateVoucherHandler,
  UpdateVoucherHandler,
];

@Global()
@Module({
  imports: [CqrsModule, CatalogModule],
  controllers: [PricingController],
  providers: [
    ...handlers,
    PricingService,
    PricingEventsHandler,
    PricingEventsConsumer,
    { provide: PRICING_POLICY, useValue: DEFAULT_PRICING_POLICY },
    {
      provide: PRICING_REPOSITORY,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexPricingRepository(knex),
    },
    {
      provide: PRICING_UNIT_OF_WORK,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexPricingUnitOfWork(knex),
    },
    {
      provide: PRICING_CATALOG,
      inject: [CATALOG_PORT],
      useFactory: (catalog: CatalogPort) => catalog,
    },
    {
      provide: PRICING_SHIPPING,
      inject: [PRICING_POLICY],
      useFactory: (policy: typeof DEFAULT_PRICING_POLICY) =>
        new ConfiguredShippingPort(policy.shipping),
    },
    { provide: PRICING_PORT, useExisting: PricingService },
    { provide: PRICING_EVENT_HANDLER, useExisting: PricingService },
  ],
  exports: [PRICING_PORT],
})
export class PricingModule {}
