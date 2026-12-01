import type { PriceBreakdown, PricingPort } from '..';

export class InMemoryPricingPort implements PricingPort {
  constructor(
    private readonly unitPrices: Readonly<Record<string, number>>,
    private readonly currency = 'VND',
  ) {}

  async calculate(input: {
    userId: string;
    items: { variantId: string; qty: number }[];
    voucherCode?: string;
  }): Promise<PriceBreakdown> {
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
      discount: 0,
      total: subtotal,
      currency: this.currency,
    };
  }
}
