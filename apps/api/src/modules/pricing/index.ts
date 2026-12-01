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
  discount: number;
  total: number;
}>;

export interface PricingPort {
  calculate(input: {
    userId: string;
    items: { variantId: string; qty: number }[];
    voucherCode?: string;
  }): Promise<PriceBreakdown>;
}

export type { PriceChanged } from '../../shared/events/contracts';
