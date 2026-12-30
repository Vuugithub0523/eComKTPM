import { calculatePrice, PricingRuleError } from './pricing-policy';

describe('pricing policy', () => {
  it('applies member discount, order voucher, freeship, then leaves ship voucher available', () => {
    const quote = calculatePrice({
      request: {
        userId: 'u1',
        items: [{ variantId: 'v1', qty: 1 }],
        voucherCodes: ['ORDER20', 'SHIP15'],
        shipping: { zone: 'Z1', fee: 15_000, weightKg: 1, currency: 'VND' },
      },
      items: [{ variantId: 'v1', qty: 1, unitPrice: 500_000, currency: 'VND' }],
      tier: 0,
      tierRule: { tier: 0, percentBasisPoints: 500 },
      vouchers: [
        {
          code: 'ORDER20',
          category: 'ORDER',
          valueType: 'FIXED',
          value: 20_000,
          maxDiscount: 20_000,
          minimumSubtotal: 199_000,
          minimumBasis: 'GROSS_MERCHANDISE',
          minimumTier: null,
          stackWithMemberDiscount: true,
          startsAt: null,
          expiresAt: null,
          active: true,
        },
        {
          code: 'SHIP15',
          category: 'SHIPPING',
          valueType: 'FIXED',
          value: 15_000,
          maxDiscount: 15_000,
          minimumSubtotal: 149_000,
          minimumBasis: 'GROSS_MERCHANDISE',
          minimumTier: null,
          stackWithMemberDiscount: true,
          startsAt: null,
          expiresAt: null,
          active: true,
        },
      ],
      freeShippingRules: [
        { zone: 'Z1', tier: 0, minimumSubtotal: 139_000, active: true },
      ],
      shippingWeightSurchargeRules: [],
      now: '2026-12-08T00:00:00.000Z',
    });

    expect(quote.memberDiscount).toBe(25_000);
    expect(quote.orderDiscount).toBe(20_000);
    expect(quote.shippingDiscount).toBe(15_000);
    expect(quote.total).toBe(455_000);
    expect(quote.appliedVouchers.map((voucher) => voucher.code)).toEqual([
      'ORDER20',
    ]);
  });

  it('applies a shipping voucher only to remaining shipping fee', () => {
    const quote = calculatePrice({
      request: {
        userId: 'u1',
        items: [{ variantId: 'v1', qty: 1 }],
        voucherCodes: ['SHIP30'],
        shipping: { zone: 'Z5', fee: 50_000, weightKg: 1, currency: 'VND' },
      },
      items: [{ variantId: 'v1', qty: 1, unitPrice: 300_000, currency: 'VND' }],
      tier: 3,
      tierRule: { tier: 3, percentBasisPoints: 0 },
      vouchers: [
        {
          code: 'SHIP30',
          category: 'SHIPPING',
          valueType: 'FIXED',
          value: 30_000,
          maxDiscount: 30_000,
          minimumSubtotal: 299_000,
          minimumBasis: 'GROSS_MERCHANDISE',
          minimumTier: null,
          stackWithMemberDiscount: true,
          startsAt: null,
          expiresAt: null,
          active: true,
        },
      ],
      freeShippingRules: [
        { zone: 'Z5', tier: 3, minimumSubtotal: 899_000, active: true },
      ],
      shippingWeightSurchargeRules: [],
      now: '2026-12-08T00:00:00.000Z',
    });

    expect(quote.shippingDiscount).toBe(30_000);
    expect(quote.total).toBe(320_000);
    expect(quote.appliedVouchers).toHaveLength(1);
  });

  it('rejects two vouchers from the same category and more than two vouchers', () => {
    const base = {
      items: [{ variantId: 'v1', qty: 1, unitPrice: 10_000, currency: 'VND' }],
      tier: 3 as const,
      tierRule: null,
      vouchers: [],
      freeShippingRules: [],
      shippingWeightSurchargeRules: [],
      now: '2026-12-08T00:00:00.000Z',
    };
    expect(() =>
      calculatePrice({
        ...base,
        request: {
          userId: 'u',
          items: [{ variantId: 'v1', qty: 1 }],
          voucherCodes: ['A', 'B'],
        },
      }),
    ).toThrow(PricingRuleError);
    expect(() =>
      calculatePrice({
        ...base,
        request: {
          userId: 'u',
          items: [{ variantId: 'v1', qty: 1 }],
          voucherCodes: ['A', 'B', 'C'],
        },
      }),
    ).toThrow('At most two distinct vouchers');
  });

  it('uses a configured per-zone fee for the exact weight over 1 kg', () => {
    const quote = calculatePrice({
      request: {
        userId: 'u1',
        items: [{ variantId: 'v1', qty: 1 }],
        shipping: { zone: 'Z2', fee: 22_000, weightKg: 2.5, currency: 'VND' },
      },
      items: [{ variantId: 'v1', qty: 1, unitPrice: 100_000, currency: 'VND' }],
      tier: 3,
      tierRule: { tier: 3, percentBasisPoints: 0 },
      vouchers: [],
      freeShippingRules: [],
      shippingWeightSurchargeRules: [
        { zone: 'Z2', feePerKg: 8_000, roundingMode: 'EXACT', active: true },
      ],
      now: '2026-12-08T00:00:00.000Z',
    });

    expect(quote.shippingWeightSurcharge).toBe(12_000);
    expect(quote.shippingFee).toBe(34_000);
    expect(quote.total).toBe(134_000);
  });

  it('does not quote an over-1-kg package before the zone fee is configured', () => {
    expect(() =>
      calculatePrice({
        request: {
          userId: 'u1',
          items: [{ variantId: 'v1', qty: 1 }],
          shipping: { zone: 'Z2', fee: 22_000, weightKg: 1.1, currency: 'VND' },
        },
        items: [
          { variantId: 'v1', qty: 1, unitPrice: 100_000, currency: 'VND' },
        ],
        tier: 3,
        tierRule: { tier: 3, percentBasisPoints: 0 },
        vouchers: [],
        freeShippingRules: [],
        shippingWeightSurchargeRules: [],
        now: '2026-12-08T00:00:00.000Z',
      }),
    ).toThrow('No active over-1-kg fee is configured for Z2');
  });

  it('requires a confirmed minimum-subtotal basis instead of assuming one', () => {
    expect(() =>
      calculatePrice({
        request: {
          userId: 'u1',
          items: [{ variantId: 'v1', qty: 1 }],
          voucherCode: 'ORDER20',
        },
        items: [
          { variantId: 'v1', qty: 1, unitPrice: 200_000, currency: 'VND' },
        ],
        tier: 1,
        tierRule: { tier: 1, percentBasisPoints: 500 },
        vouchers: [
          {
            code: 'ORDER20',
            category: 'ORDER',
            valueType: 'FIXED',
            value: 20_000,
            maxDiscount: 20_000,
            minimumSubtotal: 199_000,
            minimumBasis: null,
            minimumTier: null,
            stackWithMemberDiscount: true,
            startsAt: null,
            expiresAt: null,
            active: true,
          },
        ],
        freeShippingRules: [],
        shippingWeightSurchargeRules: [],
        now: '2026-12-08T00:00:00.000Z',
      }),
    ).toThrow('Minimum subtotal basis for ORDER20 has not been configured');
  });
});
