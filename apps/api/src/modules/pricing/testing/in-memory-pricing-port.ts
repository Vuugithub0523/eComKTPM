import type { PriceBreakdown, PricingPort, PricingRequest } from '..';

export class InMemoryPricingPort implements PricingPort {
  constructor(
    private readonly unitPrices: Readonly<Record<string, number>>,
    private readonly currency = 'VND',
  ) {}

  async calculate(input: PricingRequest): Promise<PriceBreakdown> {
    const lines = input.items.map((item) => {
      const unitPrice = this.unitPrices[item.variantId];
      if (
        unitPrice === undefined ||
        !Number.isFinite(unitPrice) ||
        unitPrice < 0
      ) {
        throw new Error(`No valid test price configured for ${item.variantId}`);
      }
      return {
        variantId: item.variantId,
        qty: item.qty,
        unitPrice,
        lineTotal: item.qty * unitPrice,
      };
    });
    const subtotal = lines.reduce((total, line) => total + line.lineTotal, 0);
    if (!Number.isFinite(subtotal)) {
      throw new Error('Test quote total exceeds the valid number range');
    }
    return {
      lines,
      subtotal,
      memberDiscount: 0,
      orderDiscount: 0,
      shippingFee: input.shipping?.fee ?? 0,
      shippingWeightSurcharge: 0,
      shippingDiscount: 0,
      appliedVouchers: [],
      discount: 0,
      total: subtotal + (input.shipping?.fee ?? 0),
      currency: this.currency,
    };
  }

  async availableVouchers() {
    return [];
  }
  async reserveVouchers(
    _userId: string,
    codes: readonly string[],
  ): Promise<void> {
    if (codes.length > 0)
      throw new Error('In-memory pricing adapter has no voucher grants');
  }
  async releaseVouchers(): Promise<void> {}
  async confirmVouchers(): Promise<void> {}
}
