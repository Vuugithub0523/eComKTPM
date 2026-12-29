import { DEFAULT_PRICING_POLICY } from '../application/pricing.policy';
import {
  InvalidPricingInputError,
  VoucherNotApplicableError,
} from '../application/pricing.errors';
import { calculatePrice } from './price-calculator';

describe('calculatePrice', () => {
  it('applies member discount before configured shipping and returns a breakdown', () => {
    const quote = calculatePrice(
      {
        lines: [
          {
            variantId: 'variant-1',
            qty: 2,
            unitPrice: 100_000,
            lineTotal: 200_000,
          },
        ],
        memberTier: 2,
        voucherRules: [],
        voucherCodes: [],
        shippingFee: 20_000,
        now: new Date('2026-01-01T00:00:00.000Z'),
      },
      DEFAULT_PRICING_POLICY,
    );

    expect(quote).toMatchObject({
      subtotal: 200_000,
      discount: 6_000,
      shippingFee: 20_000,
      shippingDiscount: 0,
      total: 214_000,
      memberTier: 2,
    });
  });

  it('allows one merchandise voucher and one shipping voucher', () => {
    const quote = calculatePrice(
      {
        lines: [
          {
            variantId: 'variant-1',
            qty: 1,
            unitPrice: 300_000,
            lineTotal: 300_000,
          },
        ],
        memberTier: 3,
        voucherRules: DEFAULT_PRICING_POLICY.defaultVouchers,
        voucherCodes: ['WELCOME10', 'FREESHIP20'],
        shippingFee: 17_500,
        now: new Date('2026-01-01T00:00:00.000Z'),
      },
      DEFAULT_PRICING_POLICY,
    );

    expect(quote).toMatchObject({
      subtotal: 300_000,
      discount: 30_000,
      shippingFee: 17_500,
      shippingDiscount: 17_500,
      total: 270_000,
      appliedVoucherCodes: ['WELCOME10', 'FREESHIP20'],
    });
  });

  it('rejects duplicate voucher categories and malformed quantities', () => {
    expect(() =>
      calculatePrice(
        {
          lines: [
            {
              variantId: 'variant-1',
              qty: 1,
              unitPrice: 300_000,
              lineTotal: 300_000,
            },
          ],
          memberTier: 3,
          voucherRules: DEFAULT_PRICING_POLICY.defaultVouchers,
          voucherCodes: ['WELCOME10', 'WELCOME10'],
          shippingFee: 0,
          now: new Date('2026-01-01T00:00:00.000Z'),
        },
        DEFAULT_PRICING_POLICY,
      ),
    ).toThrow(InvalidPricingInputError);

    expect(() =>
      calculatePrice(
        {
          lines: [
            {
              variantId: 'variant-1',
              qty: 0,
              unitPrice: 300_000,
              lineTotal: 0,
            },
          ],
          memberTier: 3,
          voucherRules: [],
          voucherCodes: [],
          shippingFee: 0,
          now: new Date(),
        },
        DEFAULT_PRICING_POLICY,
      ),
    ).toThrow(InvalidPricingInputError);
  });

  it('rejects a voucher that does not meet its configured threshold', () => {
    expect(() =>
      calculatePrice(
        {
          lines: [
            {
              variantId: 'variant-1',
              qty: 1,
              unitPrice: 10_000,
              lineTotal: 10_000,
            },
          ],
          memberTier: 3,
          voucherRules: DEFAULT_PRICING_POLICY.defaultVouchers,
          voucherCodes: ['WELCOME10'],
          shippingFee: 0,
          now: new Date(),
        },
        DEFAULT_PRICING_POLICY,
      ),
    ).toThrow(VoucherNotApplicableError);
  });

  it('checks voucher thresholds after applying the member discount', () => {
    expect(() =>
      calculatePrice(
        {
          lines: [
            {
              variantId: 'variant-1',
              qty: 1,
              unitPrice: 300_000,
              lineTotal: 300_000,
            },
          ],
          memberTier: 2,
          voucherRules: [
            {
              code: 'ORDER295',
              type: 'ORDER_DISCOUNT',
              valueType: 'FIXED',
              value: 1_000,
              minSubtotal: 295_000,
              maxDiscount: null,
              active: true,
              validFrom: null,
              validUntil: null,
            },
          ],
          voucherCodes: ['ORDER295'],
          shippingFee: 0,
          now: new Date('2026-01-01T00:00:00.000Z'),
        },
        DEFAULT_PRICING_POLICY,
      ),
    ).toThrow(VoucherNotApplicableError);
  });
});
