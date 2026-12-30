import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import knexFactory from 'knex';
import { runModuleMigrations } from '../../../shared/migrations/run-migrations';
import { KnexPricingPolicyRepository } from '../infrastructure/knex-pricing-policy.repository';
import type { MemberTier, ShippingZone, VoucherCategory } from '../index';

const tierDiscounts: ReadonlyArray<{
  tier: MemberTier;
  percentBasisPoints: number;
}> = [
  { tier: 3, percentBasisPoints: 0 },
  { tier: 2, percentBasisPoints: 200 },
  { tier: 1, percentBasisPoints: 400 },
  { tier: 0, percentBasisPoints: 500 },
];

const freeShippingMinimums: Record<ShippingZone, Record<MemberTier, number>> = {
  Z1: { 3: 199_000, 2: 179_000, 1: 159_000, 0: 139_000 },
  Z2: { 3: 299_000, 2: 269_000, 1: 239_000, 0: 209_000 },
  Z3: { 3: 399_000, 2: 359_000, 1: 319_000, 0: 279_000 },
  Z4: { 3: 599_000, 2: 539_000, 1: 479_000, 0: 419_000 },
  Z5: { 3: 899_000, 2: 809_000, 1: 719_000, 0: 629_000 },
};

const vouchers: ReadonlyArray<{
  tier: MemberTier;
  category: VoucherCategory;
  value: number;
  minimum: number;
  monthlyQuantity: number;
}> = [
  {
    tier: 3,
    category: 'SHIPPING',
    value: 15_000,
    minimum: 149_000,
    monthlyQuantity: 1,
  },
  {
    tier: 3,
    category: 'ORDER',
    value: 20_000,
    minimum: 199_000,
    monthlyQuantity: 1,
  },
  {
    tier: 2,
    category: 'SHIPPING',
    value: 20_000,
    minimum: 199_000,
    monthlyQuantity: 2,
  },
  {
    tier: 2,
    category: 'ORDER',
    value: 30_000,
    minimum: 299_000,
    monthlyQuantity: 2,
  },
  {
    tier: 1,
    category: 'SHIPPING',
    value: 30_000,
    minimum: 299_000,
    monthlyQuantity: 3,
  },
  {
    tier: 1,
    category: 'ORDER',
    value: 50_000,
    minimum: 499_000,
    monthlyQuantity: 3,
  },
  {
    tier: 0,
    category: 'SHIPPING',
    value: 50_000,
    minimum: 499_000,
    monthlyQuantity: 4,
  },
  {
    tier: 0,
    category: 'ORDER',
    value: 100_000,
    minimum: 799_000,
    monthlyQuantity: 4,
  },
];

async function loadEnv(): Promise<void> {
  try {
    const text = await readFile(resolve(process.cwd(), '../../.env'), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
      if (
        match?.[1] &&
        match[2] !== undefined &&
        process.env[match[1]] === undefined
      )
        process.env[match[1]] = match[2];
    }
  } catch {
    // Docker Compose supplies environment variables directly.
  }
}

async function seed(): Promise<void> {
  await loadEnv();
  const databaseUrl =
    process.env.DATABASE_URL ??
    `postgres://${process.env.POSTGRES_USER ?? 'ecom'}:${process.env.POSTGRES_PASSWORD ?? 'change-me-local'}@localhost:5432/${process.env.POSTGRES_DB ?? 'ecom'}`;
  const knex = knexFactory({ client: 'pg', connection: databaseUrl });
  try {
    await runModuleMigrations(knex);
    const repository = new KnexPricingPolicyRepository(knex);
    for (const rule of tierDiscounts)
      await repository.saveTierDiscount(
        rule.tier,
        rule.percentBasisPoints,
        true,
      );
    for (const [zone, tiers] of Object.entries(freeShippingMinimums) as [
      ShippingZone,
      Record<MemberTier, number>,
    ][]) {
      for (const [tier, minimumSubtotal] of Object.entries(tiers) as [
        `${MemberTier}`,
        number,
      ][]) {
        await repository.saveFreeShippingRule({
          zone,
          tier: Number(tier) as MemberTier,
          minimumSubtotal,
          active: true,
        });
      }
    }
    for (const rule of vouchers) {
      await repository.saveVoucherEntitlement({
        tier: rule.tier,
        category: rule.category,
        value: rule.value,
        minimum_subtotal: rule.minimum,
        minimum_basis: null,
        monthly_quantity: rule.monthlyQuantity,
        validity_days: 30,
        active: false,
      });
    }
    console.info(
      'Pricing policy seed complete: 4 tier discounts, 20 free-shipping rules, 8 voucher entitlements (inactive until minimum-subtotal basis is confirmed).',
    );
  } finally {
    await knex.destroy();
  }
}

void seed().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
