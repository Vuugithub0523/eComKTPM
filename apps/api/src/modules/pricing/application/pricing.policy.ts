export type MemberTier = 0 | 1 | 2 | 3;
export type VoucherType = 'SHIPPING' | 'ORDER_DISCOUNT';
export type VoucherValueType = 'PERCENT' | 'FIXED';

export type VoucherRule = Readonly<{
  code: string;
  type: VoucherType;
  valueType: VoucherValueType;
  value: number;
  minSubtotal: number;
  maxDiscount: number | null;
  active: boolean;
  validFrom: string | null;
  validUntil: string | null;
}>;

export type PricingPolicy = Readonly<{
  currency: string;
  defaultTier: MemberTier;
  memberDiscountPercent: Readonly<Record<MemberTier, number>>;
  shipping: Readonly<{
    baseFee: number;
    feePerKm: number;
    defaultDistanceKm: number;
    freeShippingThreshold: number;
  }>;
  voucherHoldTtlSeconds: number;
  defaultVouchers: readonly VoucherRule[];
}>;

export const DEFAULT_PRICING_POLICY: PricingPolicy = {
  currency: 'VND',
  defaultTier: 3,
  memberDiscountPercent: {
    0: 10,
    1: 7,
    2: 3,
    3: 0,
  },
  shipping: {
    baseFee: 15_000,
    feePerKm: 2_500,
    defaultDistanceKm: 5,
    freeShippingThreshold: 500_000,
  },
  voucherHoldTtlSeconds: 900,
  defaultVouchers: [
    {
      code: 'WELCOME10',
      type: 'ORDER_DISCOUNT',
      valueType: 'PERCENT',
      value: 10,
      minSubtotal: 200_000,
      maxDiscount: 50_000,
      active: true,
      validFrom: null,
      validUntil: null,
    },
    {
      code: 'FREESHIP20',
      type: 'SHIPPING',
      valueType: 'FIXED',
      value: 20_000,
      minSubtotal: 100_000,
      maxDiscount: 20_000,
      active: true,
      validFrom: null,
      validUntil: null,
    },
  ],
};

export function isMemberTier(value: unknown): value is MemberTier {
  return value === 0 || value === 1 || value === 2 || value === 3;
}
