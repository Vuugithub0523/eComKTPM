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

interface PriceComponent {
  calculate(): PriceBreakdown;
}

class BasePrice implements PriceComponent {
  constructor(
    private readonly input: PriceCalculatorInput,
    private readonly policy: PricingPolicy,
  ) {}

  calculate(): PriceBreakdown {
    const lines = this.input.lines.map((line) => ({
      ...line,
      lineTotal: money(line.qty * line.unitPrice),
    }));
    const subtotal = money(
      lines.reduce((sum, line) => sum + line.lineTotal, 0),
    );
    return {
      currency: this.policy.currency,
      lines,
      subtotal,
      discount: 0,
      total: subtotal,
      shippingFee: 0,
      shippingDiscount: 0,
      memberTier: this.input.memberTier,
      appliedVoucherCodes: [],
    };
  }
}

class MemberDiscountDecorator implements PriceComponent {
  constructor(
    private readonly component: PriceComponent,
    private readonly policy: PricingPolicy,
    private readonly memberTier: MemberTier,
  ) {}

  calculate(): PriceBreakdown {
    const price = this.component.calculate();
    const discount = money(
      (price.subtotal * this.policy.memberDiscountPercent[this.memberTier]) /
        100,
    );
    return {
      ...price,
      discount,
      total: Math.max(0, price.subtotal - discount),
    };
  }
}

class VoucherDecorator implements PriceComponent {
  constructor(
    private readonly component: PriceComponent,
    private readonly input: PriceCalculatorInput,
  ) {}

  calculate(): PriceBreakdown {
    const price = this.component.calculate();
    const afterMemberDiscount = Math.max(0, price.subtotal - price.discount);
    let orderDiscount = 0;
    let shippingDiscount = 0;
    const appliedVoucherCodes: string[] = [];
    const voucherTypes = new Set<string>();
    const voucherByCode = new Map(
      this.input.voucherRules.map((voucher) => [
        voucher.code.toUpperCase(),
        voucher,
      ]),
    );

    for (const rawCode of this.input.voucherCodes) {
      const code = rawCode.trim().toUpperCase();
      const voucher = voucherByCode.get(code);
      if (!voucher) {
        throw new VoucherNotFoundError(`Voucher ${code} was not found`);
      }
      if (
        !voucher.active ||
        (voucher.validFrom !== null &&
          this.input.now < new Date(voucher.validFrom)) ||
        (voucher.validUntil !== null &&
          this.input.now > new Date(voucher.validUntil)) ||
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
          : this.input.shippingFee;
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

    shippingDiscount = Math.min(this.input.shippingFee, shippingDiscount);
    return {
      ...price,
      discount: money(price.discount + orderDiscount),
      total: Math.max(0, afterMemberDiscount - orderDiscount),
      shippingDiscount,
      appliedVoucherCodes,
    };
  }
}

class ShippingFeeDecorator implements PriceComponent {
  constructor(
    private readonly component: PriceComponent,
    private readonly shippingFee: number,
  ) {}

  calculate(): PriceBreakdown {
    const price = this.component.calculate();
    return {
      ...price,
      shippingFee: this.shippingFee,
      total: money(
        price.total + this.shippingFee - (price.shippingDiscount ?? 0),
      ),
    };
  }
}

export function calculatePrice(
  input: PriceCalculatorInput,
  policy: PricingPolicy,
): PriceBreakdown {
  validateInput(input);
  return new ShippingFeeDecorator(
    new VoucherDecorator(
      new MemberDiscountDecorator(
        new BasePrice(input, policy),
        policy,
        input.memberTier,
      ),
      input,
    ),
    input.shippingFee,
  ).calculate();
}

function validateInput(input: PriceCalculatorInput): void {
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
}

function money(value: number): number {
  if (!Number.isSafeInteger(Math.round(value))) {
    throw new InvalidPricingInputError('Price exceeds the supported range');
  }
  return Math.round(value);
}
