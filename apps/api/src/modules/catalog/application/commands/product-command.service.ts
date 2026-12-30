import { randomUUID } from 'node:crypto';
import type { AttributePool } from '../../domain/attribute-pool';
import { CategoryTree } from '../../domain/category';
import {
  CategoryNotFoundError,
  DuplicateSkuError,
  ProductNotFoundError,
} from '../../domain/errors';
import { Product } from '../../domain/product';
import { Variant } from '../../domain/variant';
import type {
  CatalogEventOutbox,
  CatalogUnitOfWork,
  CategoryRepository,
  Clock,
  ProductRepository,
} from '../ports/catalog-ports';
import { priceChangedEvent, productEvent } from '../product-events';
import {
  attributeOrNull,
  DEFAULT_CURRENCY,
  type CloneProductInput,
  type CommandContext,
  type CreateProductInput,
  type UpdateProductInput,
  type VariantInput,
} from './product-inputs';

/**
 * Write side of Catalog. Every mutation saves the aggregate and appends the
 * matching event to catalog.outbox inside one transaction.
 */
export class ProductCommandService<TTransaction> {
  constructor(
    private readonly products: ProductRepository<TTransaction>,
    private readonly categories: CategoryRepository<TTransaction>,
    private readonly unitOfWork: CatalogUnitOfWork<TTransaction>,
    private readonly outbox: CatalogEventOutbox<TTransaction>,
    private readonly pool: AttributePool,
    private readonly clock: Clock,
    private readonly createId: () => string = randomUUID,
  ) {}

  async create(
    input: CreateProductInput,
    context: CommandContext = {},
  ): Promise<Product> {
    const now = this.clock.now();
    const categoryPath = await this.resolveCategoryPath(input.categoryId);
    const product = Product.create({
      id: this.createId(),
      sku: input.sku,
      slug: input.slug,
      name: input.name,
      description: input.description ?? '',
      kind: input.kind ?? 'SIMPLE',
      status: input.status ?? 'ACTIVE',
      categoryId: input.categoryId,
      brand: attributeOrNull(this.pool, 'brand', input.brand),
      variants: input.variants.map((variant) => this.toVariant(variant)),
      components: input.components ?? [],
      now,
    });
    await this.unitOfWork.execute(async (transaction) => {
      await this.assertUniqueSkus(product, transaction);
      await this.products.insert(product, transaction);
      await this.outbox.append(
        productEvent(
          'ProductCreated',
          product,
          categoryPath,
          this.identity(now, context),
        ),
        transaction,
      );
    });
    return product;
  }

  async update(
    productId: string,
    input: UpdateProductInput,
    context: CommandContext = {},
  ): Promise<Product> {
    return this.mutate(
      productId,
      input.expectedVersion,
      context,
      async (product, now) => {
        product.updateDetails(
          {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.slug !== undefined ? { slug: input.slug } : {}),
            ...(input.description !== undefined
              ? { description: input.description }
              : {}),
            ...(input.status !== undefined ? { status: input.status } : {}),
            ...(input.categoryId !== undefined
              ? { categoryId: input.categoryId }
              : {}),
            ...(input.brand !== undefined
              ? { brand: attributeOrNull(this.pool, 'brand', input.brand) }
              : {}),
          },
          now,
        );
        if (input.components !== undefined) {
          product.replaceComponents(input.components, now);
        }
        return [];
      },
    );
  }

  /** Soft delete: archived products keep their IDs and emit ProductUpdated. */
  archive(
    productId: string,
    expectedVersion: number,
    context: CommandContext = {},
  ): Promise<Product> {
    return this.update(
      productId,
      { expectedVersion, status: 'ARCHIVED' },
      context,
    );
  }

  async addVariant(
    productId: string,
    expectedVersion: number,
    input: VariantInput,
    context: CommandContext = {},
  ): Promise<Product> {
    return this.mutate(
      productId,
      expectedVersion,
      context,
      async (product, now) => {
        product.addVariant(this.toVariant(input), now);
        return [];
      },
    );
  }

  async removeVariant(
    productId: string,
    expectedVersion: number,
    variantId: string,
    context: CommandContext = {},
  ): Promise<Product> {
    return this.mutate(
      productId,
      expectedVersion,
      context,
      async (product, now) => {
        product.removeVariant(variantId, now);
        return [];
      },
    );
  }

  async changePrice(
    productId: string,
    expectedVersion: number,
    variantId: string,
    listPrice: number,
    context: CommandContext = {},
  ): Promise<Product> {
    return this.mutate(
      productId,
      expectedVersion,
      context,
      async (product, now) => {
        const oldPrice = product.changeVariantPrice(variantId, listPrice, now);
        const variant = product.findVariant(variantId)!;
        return [
          priceChangedEvent(
            {
              productId,
              variantId,
              version: product.version,
              oldPrice,
              newPrice: listPrice,
              currency: variant.currency,
            },
            this.identity(now, context),
          ),
        ];
      },
    );
  }

  /** Prototype: copy an existing product into a DRAFT with new identity. */
  async clone(
    sourceId: string,
    input: CloneProductInput,
    context: CommandContext = {},
  ): Promise<Product> {
    const source = await this.products.findById(sourceId);
    if (!source) {
      throw new ProductNotFoundError(sourceId);
    }
    const now = this.clock.now();
    const categoryPath = await this.resolveCategoryPath(
      source.snapshot.categoryId,
    );
    let index = 0;
    const copy = source.clone(
      {
        productId: this.createId(),
        sku: input.sku,
        slug: input.slug,
        name: input.name,
        variantIdentity: () => ({
          id: this.createId(),
          sku: `${input.sku}-${String(++index).padStart(2, '0')}`,
        }),
      },
      now,
    );
    await this.unitOfWork.execute(async (transaction) => {
      await this.assertUniqueSkus(copy, transaction);
      await this.products.insert(copy, transaction);
      await this.outbox.append(
        productEvent(
          'ProductCreated',
          copy,
          categoryPath,
          this.identity(now, context),
        ),
        transaction,
      );
    });
    return copy;
  }

  private async mutate(
    productId: string,
    expectedVersion: number,
    context: CommandContext,
    apply: (
      product: Product,
      now: string,
    ) => Promise<Parameters<CatalogEventOutbox<TTransaction>['append']>[0][]>,
  ): Promise<Product> {
    return this.unitOfWork.execute(async (transaction) => {
      const product = await this.products.findById(productId, transaction);
      if (!product) {
        throw new ProductNotFoundError(productId);
      }
      const now = this.clock.now();
      const extraEvents = await apply(product, now);
      const categoryPath = await this.resolveCategoryPath(
        product.snapshot.categoryId,
      );
      await this.assertUniqueSkus(product, transaction);
      await this.products.update(product, expectedVersion, transaction);
      await this.outbox.append(
        productEvent(
          'ProductUpdated',
          product,
          categoryPath,
          this.identity(now, context),
        ),
        transaction,
      );
      for (const event of extraEvents) {
        await this.outbox.append(event, transaction);
      }
      return product;
    });
  }

  private toVariant(input: VariantInput): Variant {
    return new Variant({
      id: this.createId(),
      sku: input.sku,
      color: attributeOrNull(this.pool, 'color', input.color),
      size: attributeOrNull(this.pool, 'size', input.size),
      listPrice: input.listPrice,
      currency: input.currency ?? DEFAULT_CURRENCY,
    });
  }

  private async resolveCategoryPath(categoryId: string): Promise<string[]> {
    const tree = CategoryTree.fromSnapshots(await this.categories.findAll());
    const node = tree.find(categoryId);
    if (!node) {
      throw new CategoryNotFoundError(categoryId);
    }
    return node.path();
  }

  private async assertUniqueSkus(
    product: Product,
    transaction: TTransaction,
  ): Promise<void> {
    const skus = [
      product.snapshot.sku,
      ...product.snapshot.variants.map((v) => v.sku),
    ];
    const owned = await this.products.findById(product.id, transaction);
    const ownedSkus = new Set(
      owned
        ? [owned.snapshot.sku, ...owned.snapshot.variants.map((v) => v.sku)]
        : [],
    );
    const candidates = skus.filter((sku) => !ownedSkus.has(sku));
    if (
      candidates.length > 0 &&
      (await this.products.skuExists(candidates, transaction))
    ) {
      throw new DuplicateSkuError(candidates.join(', '));
    }
  }

  private identity(now: string, context: CommandContext) {
    return {
      createId: this.createId,
      correlationId: context.correlationId ?? this.createId(),
      occurredAt: now,
    };
  }
}
