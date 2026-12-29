import type { Knex } from 'knex';
import type { MemberTier, VoucherRule } from './pricing.policy';

export interface PricingRepository<TTransaction> {
  getMemberTier(userId: string): Promise<MemberTier | null>;
  findVoucher(code: string): Promise<VoucherRule | null>;
  listVouchers(): Promise<VoucherRule[]>;
  createVoucher(voucher: VoucherRule, transaction: TTransaction): Promise<void>;
  updateVoucher(voucher: VoucherRule, transaction: TTransaction): Promise<void>;
  saveMemberTier(
    userId: string,
    tier: MemberTier,
    version: number,
    transaction: TTransaction,
  ): Promise<void>;
  reserveVoucher(
    userId: string,
    voucher: VoucherRule,
    expiresAt: Date,
    transaction: TTransaction,
  ): Promise<void>;
  lockHeldVouchers(
    userId: string,
    orderId: string,
    now: Date,
    voucherCodes: readonly string[],
    transaction: TTransaction,
  ): Promise<void>;
  releaseOrderVouchers(
    orderId: string,
    transaction: TTransaction,
  ): Promise<void>;
  recordPriceVersion(
    variantId: string,
    version: number,
    price: number,
    occurredAt: Date,
    transaction: TTransaction,
  ): Promise<void>;
}

export interface PricingUnitOfWork<TTransaction> {
  execute<T>(work: (transaction: TTransaction) => Promise<T>): Promise<T>;
}

export type PricingTransaction = Knex.Transaction;
