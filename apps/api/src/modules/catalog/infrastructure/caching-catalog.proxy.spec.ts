import { CachingCatalogProxy } from './caching-catalog.proxy';

describe('CachingCatalogProxy', () => {
  const variant = {
    variantId: 'variant-1',
    productId: 'product-1',
    sku: 'SKU-1',
    name: 'Small',
    price: 100,
  };
  let catalog: { getVariants: jest.Mock };
  let redis: { get: jest.Mock; set: jest.Mock; del: jest.Mock };
  let logger: { warn: jest.Mock };
  let proxy: CachingCatalogProxy;

  beforeEach(() => {
    catalog = { getVariants: jest.fn().mockResolvedValue([variant]) };
    redis = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue('OK'),
      del: jest.fn().mockResolvedValue(1),
    };
    logger = { warn: jest.fn() };
    proxy = new CachingCatalogProxy(catalog, redis, logger, 60);
  });

  it('caches repository results by variant and preserves unique request order', async () => {
    redis.get.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    catalog.getVariants.mockResolvedValue([
      variant,
      {
        ...variant,
        variantId: 'variant-2',
        sku: 'SKU-2',
      },
    ]);

    const result = await proxy.getVariants([
      'variant-2',
      'variant-1',
      'variant-2',
    ]);

    expect(catalog.getVariants).toHaveBeenCalledWith([
      'variant-2',
      'variant-1',
    ]);
    expect(result.map(({ variantId }) => variantId)).toEqual([
      'variant-2',
      'variant-1',
    ]);
    expect(redis.set).toHaveBeenCalledTimes(2);
    expect(redis.set).toHaveBeenCalledWith(
      'catalog:variant:variant-1',
      JSON.stringify(variant),
      { EX: 60 },
    );
  });

  it('falls back to Catalog when Redis reads fail', async () => {
    redis.get.mockRejectedValue(new Error('Redis unavailable'));

    await expect(proxy.getVariants(['variant-1'])).resolves.toEqual([variant]);

    expect(logger.warn).toHaveBeenCalledWith(
      'Catalog Redis read failed; querying the repository directly',
      expect.any(Error),
    );
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('invalidates each distinct variant after a product change', async () => {
    await proxy.invalidateVariantIds(['variant-1', 'variant-1', 'variant-2']);

    expect(redis.del).toHaveBeenCalledTimes(2);
    expect(redis.del).toHaveBeenCalledWith('catalog:variant:variant-1');
    expect(redis.del).toHaveBeenCalledWith('catalog:variant:variant-2');
  });
});
