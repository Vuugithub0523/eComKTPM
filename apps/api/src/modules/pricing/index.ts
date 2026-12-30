// Public API for Pricing: export ports and event contracts here.

export type PriceLine = Readonly<{
  variantId: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}>;

export type PriceBreakdown = Readonly<{
  currency: string;
  lines: PriceLine[];
  subtotal: number;
  memberDiscount: number;
  orderDiscount: number;
  shippingFee: number;
  shippingWeightSurcharge: number;
  shippingDiscount: number;
  appliedVouchers: readonly AppliedVoucher[];
  discount: number;
  total: number;
}>;

export type VoucherCategory = 'SHIPPING' | 'ORDER';
export type AppliedVoucher = Readonly<{
  code: string;
  category: VoucherCategory;
  discount: number;
}>;
export type MemberTier = 0 | 1 | 2 | 3;
export type ShippingZone = 'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5';
export type ShippingPricingContext = Readonly<{
  zone: ShippingZone;
  fee: number;
  weightKg: number;
  currency: string;
}>;

export type MemberVoucher = Readonly<{
  code: string;
  category: VoucherCategory;
  value: number;
  minimumSubtotal: number;
  minimumBasis: 'GROSS_MERCHANDISE' | 'DISCOUNTED_MERCHANDISE' | null;
  expiresAt: string;
  status: 'AVAILABLE' | 'RESERVED' | 'USED' | 'EXPIRED';
}>;

export type PricingRequest = Readonly<{
  userId: string;
  items: { variantId: string; qty: number }[];
  /** Legacy single-voucher field; retained while Order adopts voucherCodes. */
  voucherCode?: string;
  voucherCodes?: readonly string[];
  shipping?: ShippingPricingContext;
}>;

export interface PricingPort {
  calculate(input: PricingRequest): Promise<PriceBreakdown>;
  availableVouchers(userId: string): Promise<readonly MemberVoucher[]>;
  reserveVouchers(
    userId: string,
    codes: readonly string[],
    orderId: string,
  ): Promise<void>;
  releaseVouchers(orderId: string): Promise<void>;
  confirmVouchers(orderId: string): Promise<void>;
}

export { PRICING_PORT } from './pricing.tokens';

// Exposed for application composition; consumers should depend on PRICING_PORT.
export { PricingModule } from './pricing.module';
export { PricingRuleError } from './domain/pricing-policy';

export type { PriceChanged } from '../../shared/events/contracts';
