import {
  cloneProduct,
  createProduct,
  InvalidCatalogProductError,
  updateProduct,
} from './product';

const now = new Date('2026-01-01T00:00:00.000Z');

describe('Catalog product aggregate', () => {
  it('creates a versioned product with generated variant identities', () => {
    const product = createProduct(
      'product-1',
      {
        name: ' Tee ',
        categoryId: 'category-1',
        brand: 'Brand',
        variants: [{ sku: 'TEE-S', name: 'Small', price: 10 }],
      },
      now,
      () => 'variant-1',
    );

    expect(product).toMatchObject({
      id: 'product-1',
      name: 'Tee',
      version: 1,
      variants: [{ variantId: 'variant-1', sku: 'TEE-S', price: 10 }],
    });
  });

  it('retains existing variant identity and increments version on update', () => {
    const product = createProduct(
      'product-1',
      {
        name: 'Tee',
        categoryId: 'category-1',
        brand: 'Brand',
        variants: [{ sku: 'TEE-S', name: 'Small', price: 10 }],
      },
      now,
      () => 'variant-1',
    );
    const updated = updateProduct(
      product,
      {
        variants: [
          {
            variantId: 'variant-1',
            sku: 'TEE-S',
            name: 'Small',
            price: 12,
          },
        ],
      },
      new Date('2026-01-02T00:00:00.000Z'),
      () => 'unexpected-variant',
    );

    expect(updated.version).toBe(2);
    expect(updated.variants[0]).toMatchObject({
      variantId: 'variant-1',
      price: 12,
    });
  });

  it('rejects variant identities owned by another product', () => {
    const product = createProduct(
      'product-1',
      {
        name: 'Tee',
        categoryId: 'category-1',
        brand: 'Brand',
        variants: [{ sku: 'TEE-S', name: 'Small', price: 10 }],
      },
      now,
      () => 'variant-1',
    );

    expect(() =>
      updateProduct(
        product,
        {
          variants: [
            {
              variantId: 'foreign-variant',
              sku: 'TEE-S',
              name: 'Small',
              price: 12,
            },
          ],
        },
        now,
        () => 'variant-2',
      ),
    ).toThrow(InvalidCatalogProductError);
  });

  it('clones a product with fresh identities and version metadata', () => {
    const source = createProduct(
      'product-1',
      {
        name: 'Tee',
        categoryId: 'category-1',
        brand: 'Brand',
        variants: [{ sku: 'TEE-S', name: 'Small', price: 10 }],
      },
      now,
      () => 'variant-1',
    );

    const clone = cloneProduct(
      { ...source, version: 4 },
      'product-2',
      new Date('2026-01-02T00:00:00.000Z'),
      () => 'variant-2',
    );

    expect(clone).toMatchObject({
      id: 'product-2',
      version: 1,
      createdAt: new Date('2026-01-02T00:00:00.000Z'),
      variants: [{ variantId: 'variant-2', sku: 'TEE-S-COPY-variant-2' }],
    });
  });
});
