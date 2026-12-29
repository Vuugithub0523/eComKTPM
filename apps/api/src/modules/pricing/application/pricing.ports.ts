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
  shippingFee?: number;
  shippingDiscount?: number;
  memberTier?: number;
  appliedVoucherCodes?: readonly string[];
}>;

export interface PricingPort {
  calculate(input: {
    userId: string;
    items: { variantId: string; qty: number }[];
    voucherCode?: string;
    voucherCodes?: string[];
    distanceKm?: number;
    reserveVouchers?: boolean;
  }): Promise<PriceBreakdown>;
}

export type ShippingQuote = Readonly<{
  fee: number;
  distanceKm: number;
}>;

export interface ShippingPort {
  quote(input: {
    merchandiseTotal: number;
    distanceKm?: number;
  }): Promise<ShippingQuote>;
}
