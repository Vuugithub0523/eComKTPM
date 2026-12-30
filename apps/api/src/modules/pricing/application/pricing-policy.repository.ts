import type {
  DiscountRule,
  FreeShippingRule,
  ShippingWeightSurchargeRule,
  VoucherRule,
} from '../domain/pricing-policy';
import type { MemberVoucher } from '../index';

export interface PricingPolicyRepository {
  tierDiscount(tier: number): Promise<DiscountRule | null>;
  vouchers(userId: string, codes: readonly string[]): Promise<VoucherRule[]>;
  freeShippingRules(): Promise<FreeShippingRule[]>;
  shippingWeightSurchargeRules(): Promise<ShippingWeightSurchargeRule[]>;
  availableVouchers(
    userId: string,
    now: string,
  ): Promise<readonly MemberVoucher[]>;
  ensureMonthlyVouchers(
    userId: string,
    tier: number,
    now: string,
  ): Promise<void>;
  reserveVouchers(
    userId: string,
    codes: readonly string[],
    orderId: string,
  ): Promise<void>;
  releaseVouchers(orderId: string): Promise<void>;
  confirmVouchers(orderId: string): Promise<void>;
}
