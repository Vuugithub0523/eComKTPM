import type { Knex } from 'knex';
import type { MemberTier, VoucherRule } from '../application/pricing.policy';
import type { PricingRepository } from '../application/pricing.repository';
import { VoucherReservedError } from '../application/pricing.errors';
import { randomUUID } from 'node:crypto';

const schema = 'pricing';

type VoucherRow = {
  code: string;
  type: VoucherRule['type'];
  value_type: VoucherRule['valueType'];
  value: string | number;
  min_subtotal: string | number;
  max_discount: string | number | null;
  active: boolean;
  valid_from: Date | string | null;
  valid_until: Date | string | null;
};

function dateValue(value: Date | string | null): string | null {
  return value === null ? null : new Date(value).toISOString();
}

export class KnexPricingRepository implements PricingRepository<Knex.Transaction> {
  constructor(private readonly knex: Knex) {}

  async getMemberTier(userId: string): Promise<MemberTier | null> {
    const row = await this.knex
      .withSchema(schema)
      .table('member_tiers')
      .select('tier')
      .where({ user_id: userId })
      .first();
    return row ? (Number(row.tier) as MemberTier) : null;
  }

  async findVoucher(code: string): Promise<VoucherRule | null> {
    const row = (await this.knex
      .withSchema(schema)
      .table('vouchers')
      .where({ code })
      .first()) as VoucherRow | undefined;
    return row ? this.toVoucher(row) : null;
  }

  async listVouchers(): Promise<VoucherRule[]> {
    const rows = (await this.knex
      .withSchema(schema)
      .table('vouchers')
      .select(
        'code',
        'type',
        'value_type',
        'value',
        'min_subtotal',
        'max_discount',
        'active',
        'valid_from',
        'valid_until',
      )
      .orderBy('code', 'asc')) as VoucherRow[];
    return rows.map((row) => this.toVoucher(row));
  }

  async createVoucher(
    voucher: VoucherRule,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction.withSchema(schema).table('vouchers').insert({
      code: voucher.code,
      type: voucher.type,
      value_type: voucher.valueType,
      value: voucher.value,
      min_subtotal: voucher.minSubtotal,
      max_discount: voucher.maxDiscount,
      active: voucher.active,
      valid_from: voucher.validFrom,
      valid_until: voucher.validUntil,
    });
  }

  async updateVoucher(
    voucher: VoucherRule,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction
      .withSchema(schema)
      .table('vouchers')
      .insert({
        code: voucher.code,
        type: voucher.type,
        value_type: voucher.valueType,
        value: voucher.value,
        min_subtotal: voucher.minSubtotal,
        max_discount: voucher.maxDiscount,
        active: voucher.active,
        valid_from: voucher.validFrom,
        valid_until: voucher.validUntil,
        updated_at: new Date(),
      })
      .onConflict('code')
      .merge({
        type: voucher.type,
        value_type: voucher.valueType,
        value: voucher.value,
        min_subtotal: voucher.minSubtotal,
        max_discount: voucher.maxDiscount,
        active: voucher.active,
        valid_from: voucher.validFrom,
        valid_until: voucher.validUntil,
        updated_at: new Date(),
      });
  }

  async saveMemberTier(
    userId: string,
    tier: MemberTier,
    version: number,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction.raw(
      `INSERT INTO pricing.member_tiers (user_id, tier, version, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE
       SET tier = EXCLUDED.tier,
           version = EXCLUDED.version,
           updated_at = EXCLUDED.updated_at
       WHERE pricing.member_tiers.version < EXCLUDED.version`,
      [userId, tier, version, new Date()],
    );
  }

  async reserveVoucher(
    userId: string,
    voucher: VoucherRule,
    expiresAt: Date,
    transaction: Knex.Transaction,
  ): Promise<void> {
    const now = new Date();
    await transaction
      .withSchema(schema)
      .table('voucher_reservations')
      .where({ user_id: userId, status: 'HELD' })
      .where('expires_at', '<=', now)
      .update({ status: 'EXPIRED' });
    const reservation = await transaction
      .withSchema(schema)
      .table('voucher_reservations')
      .where({ user_id: userId, voucher_type: voucher.type })
      .whereIn('status', ['HELD', 'LOCKED'])
      .first('id');
    if (reservation) {
      throw new VoucherReservedError(
        `A ${voucher.type} voucher is already reserved for user ${userId}`,
      );
    }
    await transaction.withSchema(schema).table('voucher_reservations').insert({
      id: randomUUID(),
      user_id: userId,
      voucher_code: voucher.code,
      voucher_type: voucher.type,
      status: 'HELD',
      expires_at: expiresAt,
      created_at: now,
    });
  }

  async lockHeldVouchers(
    userId: string,
    orderId: string,
    now: Date,
    voucherCodes: readonly string[],
    transaction: Knex.Transaction,
  ): Promise<void> {
    if (voucherCodes.length === 0) {
      return;
    }
    await transaction
      .withSchema(schema)
      .table('voucher_reservations')
      .where({ user_id: userId, status: 'HELD' })
      .whereIn('voucher_code', voucherCodes)
      .where('expires_at', '>', now)
      .update({ order_id: orderId, status: 'LOCKED' });
  }

  async releaseOrderVouchers(
    orderId: string,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction
      .withSchema(schema)
      .table('voucher_reservations')
      .where({ order_id: orderId, status: 'LOCKED' })
      .update({ status: 'RELEASED', order_id: null });
  }

  async recordPriceVersion(
    variantId: string,
    version: number,
    price: number,
    occurredAt: Date,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction.raw(
      `INSERT INTO pricing.price_event_versions
         (variant_id, version, price, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (variant_id) DO UPDATE
       SET version = EXCLUDED.version,
           price = EXCLUDED.price,
           updated_at = EXCLUDED.updated_at
       WHERE pricing.price_event_versions.version < EXCLUDED.version`,
      [variantId, version, price, occurredAt],
    );
  }

  private toVoucher(row: VoucherRow): VoucherRule {
    return {
      code: row.code,
      type: row.type,
      valueType: row.value_type,
      value: Number(row.value),
      minSubtotal: Number(row.min_subtotal),
      maxDiscount: row.max_discount === null ? null : Number(row.max_discount),
      active: row.active,
      validFrom: dateValue(row.valid_from),
      validUntil: dateValue(row.valid_until),
    };
  }
}
