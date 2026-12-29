import { createBundle, InvalidCatalogBundleError } from './bundle';
import { createProduct } from './product';

describe('Catalog bundle composite', () => {
  const product = createProduct(
    'bundle-1',
    {
      name: 'Summer set',
      categoryId: 'category-1',
      brand: 'Brand',
      variants: [{ sku: 'SET-1', name: 'One size', price: 100 }],
    },
    new Date('2026-01-01T00:00:00.000Z'),
    () => 'bundle-variant',
  );
  const components = [
    { variantId: 'variant-1', quantity: 1 },
    { variantId: 'variant-2', quantity: 2 },
  ];
  const availableVariants = components.map(({ variantId }) => ({
    variantId,
    productId: `product-${variantId}`,
    sku: `SKU-${variantId}`,
    name: variantId,
    price: 10,
  }));

  it('composes multiple variants under a single sellable bundle product', () => {
    const bundle = createBundle(product, components, availableVariants);

    expect(bundle.product.productType).toBe('BUNDLE');
    expect(bundle.product.variants).toHaveLength(1);
    expect(bundle.components).toMatchObject([
      { variantId: 'variant-1', quantity: 1 },
      { variantId: 'variant-2', quantity: 2 },
    ]);
  });

  it('rejects duplicate or unavailable component variants', () => {
    expect(() =>
      createBundle(
        product,
        [components[0]!, components[0]!],
        availableVariants,
      ),
    ).toThrow(InvalidCatalogBundleError);
    expect(() =>
      createBundle(
        product,
        [{ variantId: 'missing', quantity: 1 }, components[1]!],
        availableVariants,
      ),
    ).toThrow(InvalidCatalogBundleError);
  });
});
