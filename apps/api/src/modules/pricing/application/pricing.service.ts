import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import type { CatalogPort } from '../../catalog';
import type { PricingPort, PriceBreakdown } from './pricing.ports';
import {
  InvalidPricingInputError,
  InvalidVoucherError,
  PricingVariantNotFoundError,
  VoucherNotFoundError,
} from './pricing.errors';
import type { MemberTier, VoucherRule } from './pricing.policy';
import type { PricingPolicy } from './pricing.policy';
import type { ShippingPort } from './pricing.ports';
import { isMemberTier } from './pricing.policy';
import type {
  PricingRepository,
  PricingUnitOfWork,
} from './pricing.repository';
import {
  PRICING_CATALOG,
  PRICING_POLICY,
  PRICING_REPOSITORY,
  PRICING_SHIPPING,
  PRICING_UNIT_OF_WORK,
} from './pricing.tokens';
import { calculatePrice } from '../domain/price-calculator';

export type VoucherChanges = Partial<Omit<VoucherRule, 'code'>>;

@Injectable()
export class PricingService implements PricingPort {
  private readonly now = () => new Date();

  constructor(
    @Inject(PRICING_CATALOG) private readonly catalog: CatalogPort,
    @Inject(PRICING_REPOSITORY)
    private readonly repository: PricingRepository<Knex.Transaction>,
    @Inject(PRICING_UNIT_OF_WORK)
    private readonly unitOfWork: PricingUnitOfWork<Knex.Transaction>,
    @Inject(PRICING_POLICY) private readonly policy: PricingPolicy,
    @Inject(PRICING_SHIPPING) private readonly shipping: ShippingPort,
  ) {}

  async calculate(input: {
    userId: string;
    items: { variantId: string; qty: number }[];
    voucherCode?: string;
    voucherCodes?: string[];
    distanceKm?: number;
    reserveVouchers?: boolean;
  }): Promise<PriceBreakdown> {
    if (!input.userId) {
      throw new InvalidPricingInputError('A user ID is required for pricing');
    }
    const voucherCodes =
      input.voucherCodes ?? (input.voucherCode ? [input.voucherCode] : []);
    if (input.voucherCode && input.voucherCodes) {
      throw new InvalidPricingInputError(
        'Use voucherCode or voucherCodes, not both',
      );
    }
    const ids = [...new Set(input.items.map((item) => item.variantId))];
    if (ids.length !== input.items.length) {
      throw new InvalidPricingInputError(
        'Each variant may appear only once in a price request',
      );
    }
    const variants = await this.catalog.getVariants(ids);
    const variantsById = new Map(
      variants.map((variant) => [variant.variantId, variant]),
    );
    const lines = input.items.map((item) => {
      const variant = variantsById.get(item.variantId);
      if (!variant) {
        throw new PricingVariantNotFoundError(
          `Variant ${item.variantId} is not available`,
        );
      }
      return {
        variantId: item.variantId,
        qty: item.qty,
        unitPrice: variant.price,
        lineTotal: item.qty * variant.price,
      };
    });
    const memberTier =
      (await this.repository.getMemberTier(input.userId)) ??
      this.policy.defaultTier;
    if (!isMemberTier(memberTier)) {
      throw new InvalidPricingInputError(
        `Stored member tier for ${input.userId} is invalid`,
      );
    }
    const baseSubtotal = lines.reduce(
      (total, line) => total + Math.round(line.lineTotal),
      0,
    );
    const memberDiscount = Math.round(
      (baseSubtotal * this.policy.memberDiscountPercent[memberTier]) / 100,
    );
    const shippingQuote = await this.shipping.quote({
      merchandiseTotal: Math.max(0, baseSubtotal - memberDiscount),
      distanceKm: input.distanceKm,
    });
    const voucherRules = await Promise.all(
      voucherCodes.map((code) => this.findVoucher(code)),
    );
    const quote = calculatePrice(
      {
        lines,
        memberTier,
        voucherRules,
        voucherCodes,
        shippingFee: shippingQuote.fee,
        now: this.now(),
      },
      this.policy,
    );
    if (voucherRules.length > 0 && input.reserveVouchers !== false) {
      const createdAt = this.now();
      const expiresAt = new Date(
        createdAt.getTime() + this.policy.voucherHoldTtlSeconds * 1000,
      );
      await this.unitOfWork.execute(async (transaction) => {
        for (const voucher of voucherRules) {
          await this.repository.reserveVoucher(
            input.userId,
            voucher,
            expiresAt,
            transaction,
          );
        }
      });
    }
    return quote;
  }

  async listVouchers(): Promise<VoucherRule[]> {
    const stored = await this.repository.listVouchers();
    const byCode = new Map(
      this.policy.defaultVouchers.map((voucher) => [voucher.code, voucher]),
    );
    for (const voucher of stored) {
      byCode.set(voucher.code, voucher);
    }
    return [...byCode.values()].sort((left, right) =>
      left.code.localeCompare(right.code),
    );
  }

  async createVoucher(voucher: VoucherRule): Promise<void> {
    const normalized = normalizeVoucher(voucher);
    if (
      (await this.repository.findVoucher(normalized.code)) ||
      this.policy.defaultVouchers.some(
        (configured) => configured.code === normalized.code,
      )
    ) {
      throw new InvalidVoucherError(
        `Voucher ${normalized.code} already exists`,
      );
    }
    await this.unitOfWork.execute((transaction) =>
      this.repository.createVoucher(normalized, transaction),
    );
  }

  async updateVoucher(code: string, changes: VoucherChanges): Promise<void> {
    const current = await this.findVoucher(code);
    const updated = normalizeVoucher({
      ...current,
      ...changes,
      code: current.code,
    });
    await this.unitOfWork.execute((transaction) =>
      this.repository.updateVoucher(updated, transaction),
    );
  }

  async saveMemberTier(
    userId: string,
    tier: MemberTier,
    version: number,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await this.repository.saveMemberTier(userId, tier, version, transaction);
  }

  async attachHeldVouchers(
    userId: string,
    orderId: string,
    now: Date,
    voucherCodes: readonly string[],
    transaction: Knex.Transaction,
  ): Promise<void> {
    await this.repository.lockHeldVouchers(
      userId,
      orderId,
      now,
      voucherCodes,
      transaction,
    );
  }

  async releaseOrderVouchers(
    orderId: string,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await this.repository.releaseOrderVouchers(orderId, transaction);
  }

  async recordPriceVersion(
    variantId: string,
    version: number,
    price: number,
    occurredAt: Date,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await this.repository.recordPriceVersion(
      variantId,
      version,
      price,
      occurredAt,
      transaction,
    );
  }

  private async findVoucher(code: string): Promise<VoucherRule> {
    const normalizedCode = code.trim().toUpperCase();
    const stored = await this.repository.findVoucher(normalizedCode);
    const configured = this.policy.defaultVouchers.find(
      (voucher) => voucher.code === normalizedCode,
    );
    const voucher = stored ?? configured;
    if (!voucher) {
      throw new VoucherNotFoundError(`Voucher ${normalizedCode} was not found`);
    }
    return voucher;
  }
}

function normalizeVoucher(voucher: VoucherRule): VoucherRule {
  const code = voucher.code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,64}$/.test(code)) {
    throw new InvalidVoucherError(
      'Voucher code must contain 3 to 64 uppercase letters, digits, _ or -',
    );
  }
  if (
    (voucher.type !== 'SHIPPING' && voucher.type !== 'ORDER_DISCOUNT') ||
    (voucher.valueType !== 'PERCENT' && voucher.valueType !== 'FIXED') ||
    !Number.isFinite(voucher.value) ||
    voucher.value <= 0 ||
    (voucher.valueType === 'PERCENT' && voucher.value > 100) ||
    !Number.isFinite(voucher.minSubtotal) ||
    voucher.minSubtotal < 0 ||
    (voucher.maxDiscount !== null &&
      (!Number.isFinite(voucher.maxDiscount) || voucher.maxDiscount <= 0)) ||
    typeof voucher.active !== 'boolean'
  ) {
    throw new InvalidVoucherError('Voucher settings are invalid');
  }
  const validFrom = normalizeDate(voucher.validFrom, 'validFrom');
  const validUntil = normalizeDate(voucher.validUntil, 'validUntil');
  if (
    validFrom &&
    validUntil &&
    new Date(validUntil).getTime() <= new Date(validFrom).getTime()
  ) {
    throw new InvalidVoucherError('validUntil must be later than validFrom');
  }
  return {
    ...voucher,
    code,
    validFrom,
    validUntil,
  };
}

function normalizeDate(value: string | null, field: string): string | null {
  if (value === null) {
    return null;
  }
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) {
    throw new InvalidVoucherError(`${field} must be a valid ISO date`);
  }
  return parsed.toISOString();
}
