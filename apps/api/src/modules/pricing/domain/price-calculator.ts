import {
  InvalidMemberTierError,
  InvalidPricingInputError,
  VoucherNotApplicableError,
  VoucherNotFoundError,
} from '../application/pricing.errors';
import type {
  MemberTier,
  PricingPolicy,
  VoucherRule,
} from '../application/pricing.policy';
import type { PriceBreakdown, PriceLine } from '../application/pricing.ports';

export type PriceCalculatorInput = Readonly<{
  lines: readonly PriceLine[];
  memberTier: MemberTier;
  voucherRules: readonly VoucherRule[];
  voucherCodes: readonly string[];
  shippingFee: number;
  now: Date;
}>;

export function calculatePrice(
  input: PriceCalculatorInput,
  policy: PricingPolicy,
): PriceBreakdown {
  if (
    !Number.isInteger(input.memberTier) ||
    input.memberTier < 0 ||
    input.memberTier > 3
  ) {
    throw new InvalidMemberTierError('Member tier must be between 0 and 3');
  }
  if (
    input.lines.length === 0 ||
    input.lines.some(
      (line) =>
        !line.variantId ||
        !Number.isSafeInteger(line.qty) ||
        line.qty <= 0 ||
        !Number.isFinite(line.unitPrice) ||
        line.unitPrice < 0,
    )
  ) {
    throw new InvalidPricingInputError(
      'Pricing requires variants with positive integer quantities and valid prices',
    );
  }
  if (!Number.isFinite(input.shippingFee) || input.shippingFee < 0) {
    throw new InvalidPricingInputError(
      'Shipping fee must be a non-negative number',
    );
  }
  if (
    input.voucherCodes.length > 2 ||
    new Set(input.voucherCodes).size !== input.voucherCodes.length
  ) {
    throw new InvalidPricingInputError(
      'At most two distinct vouchers may be applied',
    );
  }

  const lines = input.lines.map((line) => ({
    ...line,
    lineTotal: money(line.qty * line.unitPrice),
  }));
  const subtotal = money(lines.reduce((sum, line) => sum + line.lineTotal, 0));
  const memberDiscount = money(
    (subtotal * policy.memberDiscountPercent[input.memberTier]) / 100,
  );
  const afterMemberDiscount = Math.max(0, subtotal - memberDiscount);

  let orderDiscount = 0;
  let shippingDiscount = 0;
  const appliedVoucherCodes: string[] = [];
  const voucherTypes = new Set<string>();
  const voucherByCode = new Map(
    input.voucherRules.map((voucher) => [voucher.code.toUpperCase(), voucher]),
  );
  for (const rawCode of input.voucherCodes) {
    const code = rawCode.trim().toUpperCase();
    const voucher = voucherByCode.get(code);
    if (!voucher) {
      throw new VoucherNotFoundError(`Voucher ${code} was not found`);
    }
    if (
      !voucher.active ||
      (voucher.validFrom !== null && input.now < new Date(voucher.validFrom)) ||
      (voucher.validUntil !== null &&
        input.now > new Date(voucher.validUntil)) ||
      afterMemberDiscount < voucher.minSubtotal ||
      voucherTypes.has(voucher.type)
    ) {
      throw new VoucherNotApplicableError(
        `Voucher ${code} is not applicable to this quote`,
      );
    }
    voucherTypes.add(voucher.type);
    const base =
      voucher.type === 'ORDER_DISCOUNT'
        ? afterMemberDiscount
        : input.shippingFee;
    const amount =
      voucher.valueType === 'PERCENT'
        ? money((base * voucher.value) / 100)
        : money(voucher.value);
    const capped =
      voucher.maxDiscount === null
        ? amount
        : Math.min(amount, voucher.maxDiscount);
    if (voucher.type === 'ORDER_DISCOUNT') {
      orderDiscount = Math.min(afterMemberDiscount, capped);
    } else {
      shippingDiscount = capped;
    }
    appliedVoucherCodes.push(code);
  }

  const shippingFee = input.shippingFee;
  shippingDiscount = Math.min(shippingFee, shippingDiscount);
  const discount = money(memberDiscount + orderDiscount);
  const total = money(
    Math.max(0, afterMemberDiscount - orderDiscount) +
      shippingFee -
      shippingDiscount,
  );
  return {
    currency: policy.currency,
    lines,
    subtotal,
    discount,
    total,
    shippingFee,
    shippingDiscount,
    memberTier: input.memberTier,
    appliedVoucherCodes,
  };
}

function money(value: number): number {
  if (!Number.isSafeInteger(Math.round(value))) {
    throw new InvalidPricingInputError('Price exceeds the supported range');
  }
  return Math.round(value);
}
