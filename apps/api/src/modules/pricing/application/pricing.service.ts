import type { CatalogPort } from '../../catalog';
import type { MemberTierPort } from '../../loyalty';
import type { PricingPort, PricingRequest } from '../index';
import {
  calculatePrice,
  normalizeVoucherCodes,
  PricingRuleError,
} from '../domain/pricing-policy';
import type { PricingPolicyRepository } from './pricing-policy.repository';

export class PricingService implements PricingPort {
  constructor(
    private readonly catalog: CatalogPort,
    private readonly memberTiers: MemberTierPort,
    private readonly policies: PricingPolicyRepository,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  async calculate(request: PricingRequest) {
    if (!request.userId || request.items.length === 0) {
      throw new PricingRuleError(
        'INVALID_REQUEST',
        'User and non-empty items are required',
      );
    }
    const ids = request.items.map((item) => item.variantId);
    const [variants, member, codes] = await Promise.all([
      this.catalog.getVariants(ids),
      this.memberTiers.getMemberTier(request.userId),
      Promise.resolve(normalizeVoucherCodes(request)),
    ]);
    if (variants.length !== new Set(ids).size) {
      throw new PricingRuleError(
        'VARIANT_UNAVAILABLE',
        'One or more variants are unavailable',
      );
    }
    await this.policies.ensureMonthlyVouchers(
      request.userId,
      member.tier,
      this.now(),
    );
    const [
      tierRule,
      vouchers,
      freeShippingRules,
      shippingWeightSurchargeRules,
    ] = await Promise.all([
      this.policies.tierDiscount(member.tier),
      this.policies.vouchers(request.userId, codes),
      this.policies.freeShippingRules(),
      this.policies.shippingWeightSurchargeRules(),
    ]);
    return calculatePrice({
      request,
      tier: member.tier,
      tierRule,
      vouchers,
      freeShippingRules,
      shippingWeightSurchargeRules,
      now: this.now(),
      items: variants.map((variant) => {
        const requested = request.items.find(
          (item) => item.variantId === variant.variantId,
        );
        if (!requested)
          throw new PricingRuleError(
            'VARIANT_UNAVAILABLE',
            'Variant not requested',
          );
        return {
          variantId: variant.variantId,
          qty: requested.qty,
          unitPrice: variant.listPrice,
          currency: variant.currency,
        };
      }),
    });
  }

  async availableVouchers(userId: string) {
    if (!userId)
      throw new PricingRuleError('INVALID_REQUEST', 'User is required');
    const member = await this.memberTiers.getMemberTier(userId);
    const now = this.now();
    await this.policies.ensureMonthlyVouchers(userId, member.tier, now);
    return this.policies.availableVouchers(userId, now);
  }

  reserveVouchers(
    userId: string,
    codes: readonly string[],
    orderId: string,
  ): Promise<void> {
    return this.policies.reserveVouchers(userId, codes, orderId);
  }

  releaseVouchers(orderId: string): Promise<void> {
    return this.policies.releaseVouchers(orderId);
  }

  confirmVouchers(orderId: string): Promise<void> {
    return this.policies.confirmVouchers(orderId);
  }
}
