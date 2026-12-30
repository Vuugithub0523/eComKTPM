import type {
  AppliedVoucher,
  MemberTier,
  PriceBreakdown,
  PriceLine,
  PricingRequest,
  ShippingZone,
  VoucherCategory,
} from '../index';

export type DiscountRule = Readonly<{
  tier: MemberTier;
  percentBasisPoints: number;
}>;

export type VoucherRule = Readonly<{
  code: string;
  category: VoucherCategory;
  valueType: 'FIXED' | 'PERCENT';
  value: number;
  maxDiscount: number | null;
  minimumSubtotal: number;
  minimumBasis: 'GROSS_MERCHANDISE' | 'DISCOUNTED_MERCHANDISE' | null;
  minimumTier: MemberTier | null;
  stackWithMemberDiscount: boolean;
  startsAt: string | null;
  expiresAt: string | null;
  active: boolean;
}>;

export type FreeShippingRule = Readonly<{
  zone: ShippingZone;
  tier: MemberTier;
  minimumSubtotal: number;
  active: boolean;
}>;

export type ShippingWeightSurchargeRule = Readonly<{
  zone: ShippingZone;
  feePerKg: number;
  roundingMode: 'EXACT' | 'CEIL';
  active: boolean;
}>;

export type PricedItem = Readonly<{
  variantId: string;
  qty: number;
  unitPrice: number;
  currency: string;
}>;

export type PricePolicyInput = Readonly<{
  request: PricingRequest;
  items: readonly PricedItem[];
  tier: MemberTier;
  tierRule: DiscountRule | null;
  vouchers: readonly VoucherRule[];
  freeShippingRules: readonly FreeShippingRule[];
  shippingWeightSurchargeRules: readonly ShippingWeightSurchargeRule[];
  now: string;
}>;

export type PriceState = {
  lines: PriceLine[];
  subtotal: number;
  currency: string;
  memberDiscount: number;
  orderDiscount: number;
  shippingFee: number;
  shippingWeightSurcharge: number;
  shippingDiscount: number;
  appliedVouchers: AppliedVoucher[];
};

export class PricingRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'PricingRuleError';
  }
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface PricingDecorator {
  apply(input: PricePolicyInput, state: PriceState): PriceState;
}

export class MemberDiscountDecorator implements PricingDecorator {
  apply(input: PricePolicyInput, state: PriceState): PriceState {
    const rule = input.tierRule;
    if (!rule || rule.tier !== input.tier) return state;
    if (
      !Number.isInteger(rule.percentBasisPoints) ||
      rule.percentBasisPoints < 0 ||
      rule.percentBasisPoints > 10_000
    ) {
      throw new PricingRuleError(
        'INVALID_TIER_RULE',
        'Tier discount basis points must be from 0 to 10000',
      );
    }
    const memberDiscount = roundMoney(
      (state.subtotal * rule.percentBasisPoints) / 10_000,
    );
    return {
      ...state,
      memberDiscount: Math.min(memberDiscount, state.subtotal),
    };
  }
}

export class VoucherDiscountDecorator implements PricingDecorator {
  apply(input: PricePolicyInput, state: PriceState): PriceState {
    const codes = normalizeVoucherCodes(input.request);
    const categories = new Set<VoucherCategory>();
    let next = state;
    for (const code of codes) {
      const rule = input.vouchers.find(
        (candidate) => candidate.code.toUpperCase() === code,
      );
      if (!rule || !rule.active || !isCurrent(rule, input.now)) {
        throw new PricingRuleError(
          'VOUCHER_UNAVAILABLE',
          `Voucher ${code} is unavailable`,
        );
      }
      if (categories.has(rule.category)) {
        throw new PricingRuleError(
          'DUPLICATE_VOUCHER_CATEGORY',
          'Only one voucher per category may be used',
        );
      }
      categories.add(rule.category);
      if (rule.minimumTier !== null && input.tier > rule.minimumTier) {
        throw new PricingRuleError(
          'VOUCHER_TIER_NOT_ELIGIBLE',
          `Member tier is not eligible for ${code}`,
        );
      }
      if (!rule.minimumBasis) {
        throw new PricingRuleError(
          'VOUCHER_RULE_INCOMPLETE',
          `Minimum subtotal basis for ${code} has not been configured`,
        );
      }
      const eligibleSubtotal =
        rule.minimumBasis === 'GROSS_MERCHANDISE'
          ? next.subtotal
          : Math.max(
              0,
              next.subtotal - next.memberDiscount - next.orderDiscount,
            );
      if (eligibleSubtotal < rule.minimumSubtotal) {
        throw new PricingRuleError(
          'VOUCHER_MINIMUM_NOT_MET',
          `Minimum order value for ${code} is not met`,
        );
      }
      if (
        !Number.isFinite(rule.value) ||
        rule.value < 0 ||
        !Number.isFinite(rule.minimumSubtotal) ||
        rule.minimumSubtotal < 0
      ) {
        throw new PricingRuleError(
          'INVALID_VOUCHER_RULE',
          `Voucher ${code} has invalid values`,
        );
      }

      if (rule.category === 'ORDER') {
        const orderBase = Math.max(
          0,
          next.subtotal -
            (rule.stackWithMemberDiscount ? next.memberDiscount : 0),
        );
        const discount = Math.min(
          amountFor(rule, orderBase),
          rule.maxDiscount === null
            ? Number.MAX_SAFE_INTEGER
            : rule.maxDiscount,
          Math.max(0, orderBase - next.orderDiscount),
        );
        if (discount <= 0) continue;
        next = {
          ...next,
          orderDiscount: roundMoney(next.orderDiscount + discount),
          appliedVouchers: [
            ...next.appliedVouchers,
            { code, category: rule.category, discount: roundMoney(discount) },
          ],
        };
      }
    }
    return next;
  }
}

export class FreeShippingDecorator implements PricingDecorator {
  apply(input: PricePolicyInput, state: PriceState): PriceState {
    const shipping = input.request.shipping;
    if (!shipping || state.shippingFee === 0) return state;
    const eligible = input.freeShippingRules.some(
      (rule) =>
        rule.active &&
        rule.zone === shipping.zone &&
        rule.tier === input.tier &&
        state.subtotal - state.memberDiscount - state.orderDiscount >=
          rule.minimumSubtotal,
    );
    if (!eligible) return state;
    return { ...state, shippingDiscount: state.shippingFee };
  }
}

export class ShippingWeightSurchargeDecorator implements PricingDecorator {
  apply(input: PricePolicyInput, state: PriceState): PriceState {
    const shipping = input.request.shipping;
    if (!shipping || shipping.weightKg <= 1) return state;
    const rule = input.shippingWeightSurchargeRules.find(
      (candidate) => candidate.active && candidate.zone === shipping.zone,
    );
    if (!rule) {
      throw new PricingRuleError(
        'SHIPPING_WEIGHT_RULE_MISSING',
        `No active over-1-kg fee is configured for ${shipping.zone}`,
      );
    }
    if (!Number.isFinite(rule.feePerKg) || rule.feePerKg < 0) {
      throw new PricingRuleError(
        'INVALID_SHIPPING_WEIGHT_RULE',
        'Per-kilogram fee must be non-negative',
      );
    }
    const excessKg = shipping.weightKg - 1;
    const billableKg =
      rule.roundingMode === 'CEIL' ? Math.ceil(excessKg) : excessKg;
    const surcharge = roundMoney(rule.feePerKg * billableKg);
    if (!Number.isFinite(surcharge))
      throw new PricingRuleError(
        'PRICE_OVERFLOW',
        'Shipping surcharge exceeds supported range',
      );
    return {
      ...state,
      shippingWeightSurcharge: surcharge,
      shippingFee: roundMoney(state.shippingFee + surcharge),
    };
  }
}

export class ShippingVoucherDecorator implements PricingDecorator {
  apply(input: PricePolicyInput, state: PriceState): PriceState {
    const codes = normalizeVoucherCodes(input.request);
    const rule = input.vouchers.find(
      (candidate) =>
        candidate.category === 'SHIPPING' &&
        codes.includes(candidate.code.toUpperCase()),
    );
    if (!rule) return state;
    if (state.shippingFee <= state.shippingDiscount) return state;
    const base = state.shippingFee - state.shippingDiscount;
    const discount = Math.min(
      amountFor(rule, base),
      rule.maxDiscount ?? Number.MAX_SAFE_INTEGER,
      base,
    );
    if (discount <= 0) return state;
    return {
      ...state,
      shippingDiscount: roundMoney(state.shippingDiscount + discount),
      appliedVouchers: [
        ...state.appliedVouchers,
        {
          code: rule.code.toUpperCase(),
          category: 'SHIPPING',
          discount: roundMoney(discount),
        },
      ],
    };
  }
}

export function calculatePrice(input: PricePolicyInput): PriceBreakdown {
  const normalized = new Map(input.items.map((item) => [item.variantId, item]));
  if (
    input.request.items.length === 0 ||
    normalized.size !== input.request.items.length
  ) {
    throw new PricingRuleError(
      'INVALID_ITEMS',
      'Pricing requires unique, non-empty variant IDs',
    );
  }
  const suppliedIds = new Set(
    input.request.items.map((item) => item.variantId),
  );
  if (
    input.items.length !== suppliedIds.size ||
    input.items.some((item) => !suppliedIds.has(item.variantId))
  ) {
    throw new PricingRuleError(
      'VARIANT_UNAVAILABLE',
      'One or more variants are unavailable',
    );
  }
  for (const item of input.request.items) {
    if (!Number.isSafeInteger(item.qty) || item.qty <= 0) {
      throw new PricingRuleError(
        'INVALID_QUANTITY',
        'Quantity must be a positive integer',
      );
    }
  }
  const currency = input.items[0]?.currency ?? 'VND';
  if (
    input.items.some(
      (item) =>
        item.currency !== currency ||
        !Number.isFinite(item.unitPrice) ||
        item.unitPrice < 0,
    )
  ) {
    throw new PricingRuleError(
      'INVALID_CURRENCY_OR_PRICE',
      'Prices must be non-negative and use one currency',
    );
  }
  const lines: PriceLine[] = input.request.items.map((requestItem) => {
    const item = normalized.get(requestItem.variantId)!;
    const lineTotal = roundMoney(item.unitPrice * requestItem.qty);
    if (!Number.isFinite(lineTotal))
      throw new PricingRuleError(
        'PRICE_OVERFLOW',
        'Line total exceeds supported range',
      );
    return {
      variantId: item.variantId,
      qty: requestItem.qty,
      unitPrice: item.unitPrice,
      lineTotal,
    };
  });
  const subtotal = roundMoney(
    lines.reduce((total, line) => total + line.lineTotal, 0),
  );
  const shipping = input.request.shipping;
  if (
    shipping &&
    (!['Z1', 'Z2', 'Z3', 'Z4', 'Z5'].includes(shipping.zone) ||
      !Number.isFinite(shipping.fee) ||
      shipping.fee < 0 ||
      !Number.isFinite(shipping.weightKg) ||
      shipping.weightKg <= 0 ||
      shipping.currency !== currency)
  ) {
    throw new PricingRuleError(
      'INVALID_SHIPPING_QUOTE',
      'Shipping zone, fee and currency are invalid',
    );
  }
  const state: PriceState = {
    lines,
    subtotal,
    currency,
    memberDiscount: 0,
    orderDiscount: 0,
    shippingFee: shipping?.fee ?? 0,
    shippingWeightSurcharge: 0,
    shippingDiscount: 0,
    appliedVouchers: [],
  };
  const afterMember = new MemberDiscountDecorator().apply(input, state);
  const afterOrderVoucher = new VoucherDiscountDecorator().apply(
    input,
    afterMember,
  );
  const afterWeightSurcharge = new ShippingWeightSurchargeDecorator().apply(
    input,
    afterOrderVoucher,
  );
  const afterFreeShipping = new FreeShippingDecorator().apply(
    input,
    afterWeightSurcharge,
  );
  const final = new ShippingVoucherDecorator().apply(input, afterFreeShipping);
  const discount = roundMoney(
    final.memberDiscount + final.orderDiscount + final.shippingDiscount,
  );
  const total = roundMoney(
    Math.max(
      0,
      final.subtotal -
        final.memberDiscount -
        final.orderDiscount +
        final.shippingFee -
        final.shippingDiscount,
    ),
  );
  return {
    lines: final.lines,
    subtotal: final.subtotal,
    memberDiscount: final.memberDiscount,
    orderDiscount: final.orderDiscount,
    shippingFee: final.shippingFee,
    shippingWeightSurcharge: final.shippingWeightSurcharge,
    shippingDiscount: final.shippingDiscount,
    appliedVouchers: final.appliedVouchers,
    discount,
    total,
    currency: final.currency,
  };
}

export function normalizeVoucherCodes(request: PricingRequest): string[] {
  const codes = [
    ...(request.voucherCode ? [request.voucherCode] : []),
    ...(request.voucherCodes ?? []),
  ]
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean);
  const distinct = [...new Set(codes)];
  if (distinct.length > 2 || distinct.length !== codes.length) {
    throw new PricingRuleError(
      'INVALID_VOUCHER_COUNT',
      'At most two distinct vouchers may be used',
    );
  }
  return distinct;
}

function amountFor(rule: VoucherRule, base: number): number {
  if (rule.valueType === 'FIXED') return roundMoney(rule.value);
  if (!Number.isFinite(rule.value) || rule.value < 0 || rule.value > 100) {
    throw new PricingRuleError(
      'INVALID_VOUCHER_RULE',
      `Voucher ${rule.code} percentage must be from 0 to 100`,
    );
  }
  return roundMoney((base * rule.value) / 100);
}

function isCurrent(rule: VoucherRule, now: string): boolean {
  const time = Date.parse(now);
  return (
    Number.isFinite(time) &&
    (rule.startsAt === null || Date.parse(rule.startsAt) <= time) &&
    (rule.expiresAt === null || Date.parse(rule.expiresAt) >= time)
  );
}
