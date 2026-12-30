import { Module } from '@nestjs/common';
import type { Knex } from 'knex';
import { KNEX } from '../../shared/database/database.module';
import { CatalogModule, CATALOG_PORT } from '../catalog';
import { MEMBER_TIER_PORT } from '../loyalty';
import type { CatalogPort } from '../catalog';
import type { MemberTierPort } from '../loyalty';
import { KnexPricingPolicyRepository } from './infrastructure/knex-pricing-policy.repository';
import { PricingMemberTierAdapter } from './infrastructure/pricing-member-tier.adapter';
import { PricingMemberTierConsumer } from './infrastructure/pricing-member-tier.consumer';
import { MemberTierEventsHandler } from './application/member-tier-events.handler';
import { PricingService } from './application/pricing.service';
import { PricingAdminController } from './presentation/pricing-admin.controller';
import { MemberVoucherController } from './presentation/member-voucher.controller';
import { PRICING_POLICY_REPOSITORY } from './pricing.tokens';
import { PRICING_PORT } from './pricing.tokens';

@Module({
  imports: [CatalogModule],
  controllers: [PricingAdminController, MemberVoucherController],
  providers: [
    {
      provide: PRICING_POLICY_REPOSITORY,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexPricingPolicyRepository(knex),
    },
    {
      provide: MEMBER_TIER_PORT,
      inject: [KNEX],
      useFactory: (knex: Knex): MemberTierPort =>
        new PricingMemberTierAdapter(knex),
    },
    MemberTierEventsHandler,
    PricingMemberTierConsumer,
    {
      provide: PRICING_PORT,
      inject: [CATALOG_PORT, MEMBER_TIER_PORT, PRICING_POLICY_REPOSITORY],
      useFactory: (
        catalog: CatalogPort,
        memberTiers: MemberTierPort,
        policies: KnexPricingPolicyRepository,
      ) => new PricingService(catalog, memberTiers, policies),
    },
  ],
  exports: [PRICING_PORT],
})
export class PricingModule {}
