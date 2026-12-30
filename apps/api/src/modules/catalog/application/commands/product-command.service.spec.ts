import { AttributePool } from '../../domain/attribute-pool';
import { Product } from '../../domain/product';
import { Variant } from '../../domain/variant';
import type {
  CatalogEventOutbox,
  CatalogUnitOfWork,
  CategoryRepository,
  Clock,
  ProductRepository,
} from '../ports/catalog-ports';
import { ProductCommandService } from './product-command.service';

describe('ProductCommandService', () => {
  it('archives a product with optimistic concurrency and emits ProductUpdated', async () => {
    const product = Product.create({
      id: 'product-1',
      sku: 'SKU-1',
      slug: 'product-1',
      name: 'Product 1',
      description: '',
      kind: 'SIMPLE',
      status: 'ACTIVE',
      categoryId: 'category-1',
      brand: null,
      variants: [
        new Variant({
          id: 'variant-1',
          sku: 'SKU-1-V1',
          color: null,
          size: null,
          listPrice: 100,
          currency: 'VND',
        }),
      ],
      components: [],
      now: '2026-12-08T00:00:00.000Z',
    });
    const transaction = {};
    const products = {
      findById: jest.fn().mockResolvedValue(product),
      findBySlug: jest.fn(),
      findByVariantIds: jest.fn(),
      skuExists: jest.fn().mockResolvedValue(false),
      insert: jest.fn(),
      update: jest.fn().mockResolvedValue(undefined),
      listPage: jest.fn(),
      listActivePage: jest.fn(),
    } as unknown as ProductRepository<object>;
    const categories = {
      findAll: jest.fn().mockResolvedValue([
        {
          id: 'category-1',
          parentId: null,
          slug: 'category-1',
          name: 'Category 1',
          sortOrder: 0,
        },
      ]),
    } as unknown as CategoryRepository<object>;
    const unitOfWork = {
      execute: jest.fn((work: (trx: object) => Promise<unknown>) =>
        work(transaction),
      ),
    } as unknown as CatalogUnitOfWork<object>;
    const outbox = {
      append: jest.fn().mockResolvedValue(undefined),
    } as unknown as CatalogEventOutbox<object>;
    const clock: Clock = { now: () => '2026-12-08T00:01:00.000Z' };
    const service = new ProductCommandService(
      products,
      categories,
      unitOfWork,
      outbox,
      new AttributePool(),
      clock,
      () => 'event-id',
    );

    await service.archive('product-1', 1);

    expect(product.snapshot.status).toBe('ARCHIVED');
    expect(products.update).toHaveBeenCalledWith(product, 1, transaction);
    expect(outbox.append).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'ProductUpdated',
        version: 1,
        payload: expect.objectContaining({
          productId: 'product-1',
          version: 2,
          status: 'ARCHIVED',
        }),
      }),
      transaction,
    );
  });
});
