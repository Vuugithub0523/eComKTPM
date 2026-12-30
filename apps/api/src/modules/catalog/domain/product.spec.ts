import { AttributePool } from './attribute-pool';
import { CategoryTree } from './category';
import { InvalidCategoryError, InvalidProductError } from './errors';
import { Product } from './product';
import { Variant } from './variant';

const NOW = '2026-01-01T00:00:00.000Z';

function variant(pool: AttributePool, id: string, price = 100): Variant {
  return new Variant({
    id,
    sku: `SKU-${id}`,
    color: pool.get('color', 'Đen'),
    size: pool.get('size', 'M'),
    listPrice: price,
    currency: 'VND',
  });
}

describe('AttributePool (Flyweight)', () => {
  it('shares one instance for equal normalized values', () => {
    const pool = new AttributePool();
    const a = pool.get('color', ' Đen ');
    const b = pool.get('color', 'Đen');
    expect(a).toBe(b);
    expect(pool.size).toBe(1);
    expect(pool.get('size', 'Đen')).not.toBe(a);
  });
});

describe('CategoryTree (Composite)', () => {
  const tree = CategoryTree.fromSnapshots([
    { id: 'men', parentId: null, slug: 'men', name: 'Nam', sortOrder: 1 },
    {
      id: 'men-tee',
      parentId: 'men',
      slug: 'tee',
      name: 'Áo thun',
      sortOrder: 2,
    },
    {
      id: 'men-shirt',
      parentId: 'men',
      slug: 'shirt',
      name: 'Sơ mi',
      sortOrder: 1,
    },
  ]);

  it('builds paths and descendant sets', () => {
    expect(tree.find('men-tee')?.path()).toEqual(['men', 'men-tee']);
    expect(tree.find('men')?.descendantIds().sort()).toEqual([
      'men',
      'men-shirt',
      'men-tee',
    ]);
    expect(tree.toTree()[0]?.children.map((c) => c.id)).toEqual([
      'men-shirt',
      'men-tee',
    ]);
  });

  it('rejects cycles and dangling parents', () => {
    expect(() =>
      CategoryTree.fromSnapshots([
        { id: 'a', parentId: 'ghost', slug: 'a', name: 'A', sortOrder: 0 },
      ]),
    ).toThrow(InvalidCategoryError);
    const root = tree.find('men')!;
    expect(() => tree.find('men-tee')!.add(root)).toThrow(InvalidCategoryError);
  });
});

describe('Product aggregate', () => {
  const pool = new AttributePool();

  function simple(): Product {
    return Product.create({
      id: 'p1',
      sku: 'P1',
      slug: 'ao-thun-demo',
      name: 'Áo thun demo',
      description: '',
      kind: 'SIMPLE',
      status: 'ACTIVE',
      categoryId: 'men-tee',
      brand: pool.get('brand', 'Demo Brand'),
      variants: [variant(pool, 'v1'), variant(pool, 'v2', 120)],
      components: [],
      now: NOW,
    });
  }

  it('bumps version on each mutation and reports old price', () => {
    const product = simple();
    expect(product.version).toBe(1);
    const old = product.changeVariantPrice('v2', 150, NOW);
    expect(old).toBe(120);
    expect(product.version).toBe(2);
    product.updateDetails({ name: 'Mới' }, NOW);
    expect(product.version).toBe(3);
  });

  it('rejects invalid slugs, duplicate skus and negative prices', () => {
    expect(() =>
      Product.create({
        ...simple().snapshot,
        slug: 'Bad Slug',
        now: NOW,
      }),
    ).toThrow(InvalidProductError);
    expect(() => simple().addVariant(variant(pool, 'v1'), NOW)).toThrow(
      InvalidProductError,
    );
    expect(() => simple().changeVariantPrice('v1', -1, NOW)).toThrow(
      InvalidProductError,
    );
  });

  it('enforces bundle composition rules (Composite)', () => {
    const bundle = Product.create({
      id: 'b1',
      sku: 'B1',
      slug: 'hop-qua-demo',
      name: 'Hộp quà demo',
      description: '',
      kind: 'BUNDLE',
      status: 'ACTIVE',
      categoryId: 'men',
      brand: null,
      variants: [variant(pool, 'bv1', 500)],
      components: [
        { variantId: 'v1', quantity: 1 },
        { variantId: 'v2', quantity: 2 },
      ],
      now: NOW,
    });
    expect(bundle.snapshot.components).toHaveLength(2);
    expect(() => bundle.replaceComponents([], NOW)).toThrow(
      InvalidProductError,
    );
    expect(() =>
      bundle.replaceComponents([{ variantId: 'bv1', quantity: 1 }], NOW),
    ).toThrow(InvalidProductError);
    expect(() =>
      simple().replaceComponents([{ variantId: 'x', quantity: 1 }], NOW),
    ).toThrow(InvalidProductError);
  });

  it('clones into a DRAFT copy with new identity (Prototype)', () => {
    const source = simple();
    const copy = source.clone(
      {
        productId: 'p2',
        sku: 'P2',
        slug: 'ao-thun-demo-copy',
        name: 'Áo thun demo (copy)',
        variantIdentity: (id) => ({ id: `${id}-copy`, sku: `SKU-${id}-copy` }),
      },
      NOW,
    );
    expect(copy.id).toBe('p2');
    expect(copy.version).toBe(1);
    expect(copy.snapshot.status).toBe('DRAFT');
    expect(copy.snapshot.variants.map((v) => v.id)).toEqual([
      'v1-copy',
      'v2-copy',
    ]);
    expect(copy.snapshot.variants[0]?.color).toBe(
      source.snapshot.variants[0]?.color,
    );
    expect(copy.snapshot.brand).toBe(source.snapshot.brand);
  });
});
