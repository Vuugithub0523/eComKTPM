import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import type { MemberVoucher } from '../index';
import type {
  DiscountRule,
  FreeShippingRule,
  ShippingWeightSurchargeRule,
  VoucherRule,
} from '../domain/pricing-policy';
import type { PricingPolicyRepository } from '../application/pricing-policy.repository';
import type { ShippingZone } from '../index';

type EntitlementRow = {
  tier: number;
  category: 'SHIPPING' | 'ORDER';
  value: string | number;
  minimum_subtotal: string | number;
  minimum_basis: 'GROSS_MERCHANDISE' | 'DISCOUNTED_MERCHANDISE' | null;
  monthly_quantity: number;
  validity_days: number;
  active: boolean;
};

export class KnexPricingPolicyRepository implements PricingPolicyRepository {
  constructor(private readonly knex: Knex) {}

  async tierDiscount(tier: number): Promise<DiscountRule | null> {
    const row = await this.knex
      .withSchema('pricing')
      .table('tier_discount_rules')
      .where({ tier, active: true })
      .first();
    return row
      ? {
          tier: Number(row.tier) as DiscountRule['tier'],
          percentBasisPoints: Number(row.percent_basis_points),
        }
      : null;
  }

  async vouchers(
    userId: string,
    codes: readonly string[],
  ): Promise<VoucherRule[]> {
    if (codes.length === 0) return [];
    const rows = await this.knex
      .withSchema('pricing')
      .table('voucher_grants')
      .where({ user_id: userId, status: 'AVAILABLE' })
      .where('expires_at', '>', this.knex.fn.now())
      .whereIn('code', [...codes]);
    return rows.map((row) => ({
      code: String(row.code),
      category: row.category as VoucherRule['category'],
      valueType: 'FIXED',
      value: Number(row.value),
      maxDiscount: Number(row.value),
      minimumSubtotal: Number(row.minimum_subtotal),
      minimumBasis: row.minimum_basis,
      minimumTier: null,
      stackWithMemberDiscount: true,
      startsAt: null,
      expiresAt:
        row.expires_at instanceof Date
          ? row.expires_at.toISOString()
          : new Date(row.expires_at).toISOString(),
      active: true,
    }));
  }

  async freeShippingRules(): Promise<FreeShippingRule[]> {
    const rows = await this.knex
      .withSchema('pricing')
      .table('free_shipping_rules')
      .where({ active: true });
    return rows.map((row) => ({
      zone: row.zone as ShippingZone,
      tier: Number(row.tier) as FreeShippingRule['tier'],
      minimumSubtotal: Number(row.minimum_subtotal),
      active: Boolean(row.active),
    }));
  }

  async shippingWeightSurchargeRules(): Promise<ShippingWeightSurchargeRule[]> {
    const rows = await this.knex
      .withSchema('pricing')
      .table('shipping_weight_surcharge_rules')
      .where({ active: true });
    return rows.map((row) => ({
      zone: row.zone as ShippingZone,
      feePerKg: Number(row.fee_per_kg),
      roundingMode:
        row.rounding_mode as ShippingWeightSurchargeRule['roundingMode'],
      active: Boolean(row.active),
    }));
  }

  async ensureMonthlyVouchers(
    userId: string,
    tier: number,
    now: string,
  ): Promise<void> {
    const month = now.slice(0, 7);
    const instant = new Date(now);
    if (!Number.isFinite(instant.getTime()))
      throw new Error('Invalid pricing clock value');
    await this.knex.transaction(async (transaction) => {
      await transaction.raw(
        `INSERT INTO pricing.monthly_member_tiers (user_id, issued_month, tier)
         VALUES (?, ?, ?)
         ON CONFLICT (user_id, issued_month) DO UPDATE
         SET tier = LEAST(pricing.monthly_member_tiers.tier, EXCLUDED.tier)`,
        [userId, month, tier],
      );
      const monthly = await transaction
        .withSchema('pricing')
        .table('monthly_member_tiers')
        .where({ user_id: userId, issued_month: month })
        .first('tier');
      const effectiveTier = Number(monthly?.tier ?? tier);
      const entitlements = await transaction
        .withSchema('pricing')
        .table<EntitlementRow>('voucher_entitlements')
        .where({ tier: effectiveTier, active: true });
      for (const entitlement of entitlements) {
        const existing = await transaction
          .withSchema('pricing')
          .table('voucher_grants')
          .where({
            user_id: userId,
            issued_month: month,
            category: entitlement.category,
          })
          .count<{ count: string }[]>('* as count')
          .first();
        const count = Number(existing?.count ?? 0);
        for (
          let ordinal = count + 1;
          ordinal <= entitlement.monthly_quantity;
          ordinal += 1
        ) {
          const expiresAt = new Date(
            instant.getTime() + Number(entitlement.validity_days) * 86_400_000,
          );
          await transaction
            .withSchema('pricing')
            .table('voucher_grants')
            .insert({
              code: randomUUID().replaceAll('-', '').toUpperCase(),
              user_id: userId,
              tier: effectiveTier,
              category: entitlement.category,
              value: entitlement.value,
              minimum_subtotal: entitlement.minimum_subtotal,
              minimum_basis: entitlement.minimum_basis,
              issued_month: month,
              ordinal,
              status: 'AVAILABLE',
              issued_at: instant.toISOString(),
              expires_at: expiresAt.toISOString(),
            })
            .onConflict(['user_id', 'issued_month', 'category', 'ordinal'])
            .ignore();
        }
      }
    });
  }

  async availableVouchers(
    userId: string,
    now: string,
  ): Promise<readonly MemberVoucher[]> {
    await this.knex
      .withSchema('pricing')
      .table('voucher_grants')
      .where({ user_id: userId, status: 'AVAILABLE' })
      .andWhere('expires_at', '<=', now)
      .update({ status: 'EXPIRED' });
    const rows = await this.knex
      .withSchema('pricing')
      .table('voucher_grants')
      .where({ user_id: userId, status: 'AVAILABLE' })
      .orderBy('expires_at')
      .orderBy('code');
    return rows.map((row) => ({
      code: String(row.code),
      category: row.category as MemberVoucher['category'],
      value: Number(row.value),
      minimumSubtotal: Number(row.minimum_subtotal),
      minimumBasis: row.minimum_basis,
      expiresAt:
        row.expires_at instanceof Date
          ? row.expires_at.toISOString()
          : new Date(row.expires_at).toISOString(),
      status: row.status as MemberVoucher['status'],
    }));
  }

  async reserveVouchers(
    userId: string,
    codes: readonly string[],
    orderId: string,
  ): Promise<void> {
    const normalized = codes.map((code) => code.trim().toUpperCase());
    const distinct = [...new Set(normalized)];
    if (!userId || !orderId)
      throw new Error('Member and order IDs are required to reserve vouchers');
    if (
      normalized.some((code) => !code) ||
      distinct.length > 2 ||
      distinct.length !== codes.length
    ) {
      throw new Error('At most two distinct vouchers may be reserved');
    }
    if (distinct.length === 0) return;
    await this.knex.transaction(async (transaction) => {
      const rows = await transaction
        .withSchema('pricing')
        .table('voucher_grants')
        .select('code', 'category', 'status', 'reserved_order_id', 'expires_at')
        .where({ user_id: userId })
        .whereIn('code', distinct)
        .forUpdate();
      if (rows.length !== distinct.length)
        throw new Error(
          'One or more vouchers are not available to this member',
        );
      const categories = new Set<string>();
      const toReserve: string[] = [];
      for (const row of rows) {
        if (categories.has(String(row.category)))
          throw new Error('Only one voucher per category may be reserved');
        categories.add(String(row.category));
        if (row.status === 'RESERVED' && row.reserved_order_id === orderId)
          continue;
        const expiresAt =
          row.expires_at instanceof Date
            ? row.expires_at.getTime()
            : new Date(row.expires_at).getTime();
        if (
          row.status !== 'AVAILABLE' ||
          !Number.isFinite(expiresAt) ||
          expiresAt <= Date.now()
        ) {
          throw new Error(
            'One or more vouchers are not available to this member',
          );
        }
        toReserve.push(String(row.code));
      }
      if (toReserve.length > 0) {
        await transaction
          .withSchema('pricing')
          .table('voucher_grants')
          .where({ user_id: userId, status: 'AVAILABLE' })
          .whereIn('code', toReserve)
          .update({ status: 'RESERVED', reserved_order_id: orderId });
      }
    });
  }

  async releaseVouchers(orderId: string): Promise<void> {
    await this.knex
      .withSchema('pricing')
      .table('voucher_grants')
      .where({ reserved_order_id: orderId, status: 'RESERVED' })
      .update({
        status: this.knex.raw(
          "CASE WHEN expires_at <= NOW() THEN 'EXPIRED' ELSE 'AVAILABLE' END",
        ),
        reserved_order_id: null,
      });
  }

  async confirmVouchers(orderId: string): Promise<void> {
    await this.knex
      .withSchema('pricing')
      .table('voucher_grants')
      .where({ reserved_order_id: orderId, status: 'RESERVED' })
      .update({ status: 'USED', used_at: this.knex.fn.now() });
  }

  async saveTierDiscount(
    tier: number,
    percentBasisPoints: number,
    active: boolean,
  ): Promise<void> {
    await this.knex
      .withSchema('pricing')
      .table('tier_discount_rules')
      .insert({ tier, percent_basis_points: percentBasisPoints, active })
      .onConflict('tier')
      .merge(['percent_basis_points', 'active']);
  }

  async saveVoucherEntitlement(
    rule: EntitlementRow & { active: boolean },
  ): Promise<void> {
    await this.knex
      .withSchema('pricing')
      .table('voucher_entitlements')
      .insert(rule)
      .onConflict(['tier', 'category'])
      .merge([
        'value',
        'minimum_subtotal',
        'minimum_basis',
        'monthly_quantity',
        'validity_days',
        'active',
      ]);
  }

  async listVoucherEntitlements() {
    return this.knex
      .withSchema('pricing')
      .table('voucher_entitlements')
      .select('*')
      .orderBy('tier')
      .orderBy('category');
  }

  async saveFreeShippingRule(rule: FreeShippingRule): Promise<void> {
    await this.knex
      .withSchema('pricing')
      .table('free_shipping_rules')
      .insert({
        id: randomUUID(),
        zone: rule.zone,
        tier: rule.tier,
        minimum_subtotal: rule.minimumSubtotal,
        active: rule.active,
      })
      .onConflict(['zone', 'tier'])
      .merge(['minimum_subtotal', 'active']);
  }

  async listFreeShippingRules() {
    return this.knex
      .withSchema('pricing')
      .table('free_shipping_rules')
      .select('*')
      .orderBy('zone')
      .orderBy('tier');
  }

  async saveShippingWeightSurchargeRule(
    rule: ShippingWeightSurchargeRule,
  ): Promise<void> {
    await this.knex
      .withSchema('pricing')
      .table('shipping_weight_surcharge_rules')
      .insert({
        id: randomUUID(),
        zone: rule.zone,
        fee_per_kg: rule.feePerKg,
        rounding_mode: rule.roundingMode,
        active: rule.active,
        updated_at: this.knex.fn.now(),
      })
      .onConflict('zone')
      .merge(['fee_per_kg', 'rounding_mode', 'active', 'updated_at']);
  }

  async listShippingWeightSurchargeRules() {
    return this.knex
      .withSchema('pricing')
      .table('shipping_weight_surcharge_rules')
      .select('*')
      .orderBy('zone');
  }
}
