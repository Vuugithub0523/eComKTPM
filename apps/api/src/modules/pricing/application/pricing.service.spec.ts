import type { Knex } from 'knex';
import type { CatalogPort } from '../../catalog';
import type {
  PricingRepository,
  PricingUnitOfWork,
} from './pricing.repository';
import type { MemberTier, VoucherRule } from './pricing.policy';
import { DEFAULT_PRICING_POLICY } from './pricing.policy';
import { PricingService } from './pricing.service';

class InMemoryPricingRepository implements PricingRepository<Knex.Transaction> {
  tier: MemberTier | null = 1;
  reservations: string[] = [];

  async getMemberTier(): Promise<MemberTier | null> {
    return this.tier;
  }

  async findVoucher(): Promise<VoucherRule | null> {
    return null;
  }

  async listVouchers(): Promise<VoucherRule[]> {
    return [];
  }

  async createVoucher(): Promise<void> {}

  async updateVoucher(): Promise<void> {}

  async saveMemberTier(): Promise<void> {}

  async reserveVoucher(_userId: string, voucher: VoucherRule): Promise<void> {
    this.reservations.push(voucher.code);
  }

  async lockHeldVouchers(): Promise<void> {}

  async releaseOrderVouchers(): Promise<void> {}

  async recordPriceVersion(): Promise<void> {}
}

class UnusedPricingUnitOfWork implements PricingUnitOfWork<Knex.Transaction> {
  execute<T>(_work: (transaction: Knex.Transaction) => Promise<T>): Promise<T> {
    return Promise.reject(new Error('Unexpected quote reservation'));
  }
}

describe('PricingService', () => {
  it('uses Catalog current prices and makes quote-only voucher checks side-effect free', async () => {
    const repository = new InMemoryPricingRepository();
    const catalog: CatalogPort = {
      getVariants: async (ids) =>
        ids.includes('variant-1')
          ? [
              {
                variantId: 'variant-1',
                productId: 'product-1',
                sku: 'SKU-1',
                name: 'Item',
                price: 300_000,
              },
            ]
          : [],
    };
    const service = new PricingService(
      catalog,
      repository,
      new UnusedPricingUnitOfWork(),
      DEFAULT_PRICING_POLICY,
      {
        quote: async () => ({ fee: 27_500, distanceKm: 5 }),
      },
    );

    const quote = await service.calculate({
      userId: 'user-1',
      items: [{ variantId: 'variant-1', qty: 1 }],
      voucherCode: 'WELCOME10',
      reserveVouchers: false,
    });

    expect(quote).toMatchObject({
      subtotal: 300_000,
      discount: 48_900,
      shippingFee: 27_500,
      total: 278_600,
      memberTier: 1,
      appliedVoucherCodes: ['WELCOME10'],
    });
    expect(repository.reservations).toEqual([]);
  });
});
