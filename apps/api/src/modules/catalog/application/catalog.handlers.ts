import { Inject, Injectable } from '@nestjs/common';
import { CommandHandler, QueryHandler } from '@nestjs/cqrs';
import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import type { DomainEvent } from '../../../shared/events/domain-event';
import type { CatalogCategory } from '../domain/category-node';
import { InvalidCatalogCategoryError } from '../domain/category-node';
import { createBundle } from '../domain/bundle';
import type { BundleComponent } from '../domain/bundle';
import {
  cloneProduct,
  createProduct,
  updateProduct,
  type CatalogProduct,
} from '../domain/product';
import {
  CatalogBundleNotFoundError,
  CatalogCategoryInUseError,
  CatalogCategoryNotFoundError,
  CatalogProductNotFoundError,
} from './catalog.errors';
import type {
  CatalogEventOutbox,
  CatalogPort,
  CatalogRepository,
  CatalogVariantCache,
  CatalogUnitOfWork,
} from './catalog.ports';
import {
  CATALOG_CLOCK,
  CATALOG_PORT,
  CATALOG_EVENT_OUTBOX,
  CATALOG_ID_GENERATOR,
  CATALOG_REPOSITORY,
  CATALOG_UNIT_OF_WORK,
  CATALOG_VARIANT_CACHE,
} from './catalog.tokens';
import {
  CreateCategoryCommand,
  CloneProductCommand,
  CreateBundleCommand,
  CreateProductCommand,
  DeleteCategoryCommand,
  DeleteProductCommand,
  GetBundleQuery,
  GetProductQuery,
  ListCategoriesQuery,
  ListProductsQuery,
  UpdateCategoryCommand,
  UpdateProductCommand,
} from './catalog.commands';

type ProductEventPayload = Readonly<{
  productId: string;
  version: number;
  name: string;
  category: string;
  brand: string;
  variants: readonly Readonly<{
    variantId: string;
    color: string | null;
    size: string | null;
    price: number;
  }>[];
  mainImage: string | null;
}>;

function productCreatedEvent(
  product: CatalogProduct,
  category: string,
  createId: () => string,
  correlationId?: string,
): DomainEvent<'ProductCreated', ProductEventPayload> {
  return {
    eventId: createId(),
    occurredAt: product.createdAt.toISOString(),
    correlationId: correlationId ?? createId(),
    version: product.version,
    eventType: 'ProductCreated',
    payload: {
      productId: product.id,
      version: product.version,
      name: product.name,
      category,
      brand: product.brand,
      variants: product.variants.map(({ variantId, color, size, price }) => ({
        variantId,
        color,
        size,
        price,
      })),
      mainImage: product.mainImage,
    },
  };
}

@Injectable()
@CommandHandler(CreateProductCommand)
export class CreateProductHandler {
  constructor(
    @Inject(CATALOG_REPOSITORY)
    private readonly products: CatalogRepository<Knex.Transaction>,
    @Inject(CATALOG_UNIT_OF_WORK)
    private readonly unitOfWork: CatalogUnitOfWork<Knex.Transaction>,
    @Inject(CATALOG_EVENT_OUTBOX)
    private readonly outbox: CatalogEventOutbox<Knex.Transaction>,
    @Inject(CATALOG_ID_GENERATOR)
    private readonly createId: () => string = randomUUID,
    @Inject(CATALOG_CLOCK) private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(command: CreateProductCommand) {
    const now = this.now();
    const product = createProduct(
      this.createId(),
      command.input,
      now,
      this.createId,
    );
    return this.unitOfWork.execute(async (transaction) => {
      const category = await this.products.findCategory(
        product.categoryId,
        transaction,
      );
      if (!category) {
        throw new CatalogCategoryNotFoundError(
          `Category ${product.categoryId} was not found`,
        );
      }
      await this.products.insertProduct(product, transaction);
      await this.outbox.append(
        productCreatedEvent(
          product,
          category.name,
          this.createId,
          command.correlationId,
        ),
        transaction,
      );
      return product;
    });
  }
}

@Injectable()
@CommandHandler(CloneProductCommand)
export class CloneProductHandler {
  constructor(
    @Inject(CATALOG_REPOSITORY)
    private readonly products: CatalogRepository<Knex.Transaction>,
    @Inject(CATALOG_UNIT_OF_WORK)
    private readonly unitOfWork: CatalogUnitOfWork<Knex.Transaction>,
    @Inject(CATALOG_EVENT_OUTBOX)
    private readonly outbox: CatalogEventOutbox<Knex.Transaction>,
    @Inject(CATALOG_ID_GENERATOR)
    private readonly createId: () => string = randomUUID,
    @Inject(CATALOG_CLOCK) private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(command: CloneProductCommand) {
    return this.unitOfWork.execute(async (transaction) => {
      const source = await this.products.findProduct(
        command.productId,
        transaction,
        true,
      );
      if (!source || source.deletedAt) {
        throw new CatalogProductNotFoundError(
          `Product ${command.productId} was not found`,
        );
      }
      const category = await this.products.findCategory(
        source.categoryId,
        transaction,
      );
      if (!category) {
        throw new CatalogCategoryNotFoundError(
          `Category ${source.categoryId} was not found`,
        );
      }
      const clone = cloneProduct(
        source,
        this.createId(),
        this.now(),
        this.createId,
      );
      await this.products.insertProduct(clone, transaction);
      if (clone.productType === 'BUNDLE') {
        const components = await this.products.listBundleComponents(
          source.id,
          transaction,
        );
        await this.products.insertBundleComponents(
          clone.id,
          components,
          transaction,
        );
      }
      await this.outbox.append(
        productCreatedEvent(
          clone,
          category.name,
          this.createId,
          command.correlationId,
        ),
        transaction,
      );
      return clone;
    });
  }
}

@Injectable()
@CommandHandler(CreateBundleCommand)
export class CreateBundleHandler {
  constructor(
    @Inject(CATALOG_REPOSITORY)
    private readonly products: CatalogRepository<Knex.Transaction>,
    @Inject(CATALOG_PORT) private readonly catalog: CatalogPort,
    @Inject(CATALOG_UNIT_OF_WORK)
    private readonly unitOfWork: CatalogUnitOfWork<Knex.Transaction>,
    @Inject(CATALOG_EVENT_OUTBOX)
    private readonly outbox: CatalogEventOutbox<Knex.Transaction>,
    @Inject(CATALOG_ID_GENERATOR)
    private readonly createId: () => string = randomUUID,
    @Inject(CATALOG_CLOCK) private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(command: CreateBundleCommand) {
    const now = this.now();
    const product = createProduct(
      this.createId(),
      command.product,
      now,
      this.createId,
    );
    const availableVariants = await this.catalog.getVariants(
      command.components.map((component) => component.variantId),
    );
    const bundle = createBundle(product, command.components, availableVariants);
    return this.unitOfWork.execute(async (transaction) => {
      const category = await this.products.findCategory(
        product.categoryId,
        transaction,
      );
      if (!category) {
        throw new CatalogCategoryNotFoundError(
          `Category ${product.categoryId} was not found`,
        );
      }
      await this.products.insertProduct(bundle.product, transaction);
      await this.products.insertBundleComponents(
        bundle.product.id,
        bundle.components,
        transaction,
      );
      await this.outbox.append(
        productCreatedEvent(
          bundle.product,
          category.name,
          this.createId,
          command.correlationId,
        ),
        transaction,
      );
      return bundle;
    });
  }
}

@Injectable()
@CommandHandler(UpdateProductCommand)
export class UpdateProductHandler {
  constructor(
    @Inject(CATALOG_REPOSITORY)
    private readonly products: CatalogRepository<Knex.Transaction>,
    @Inject(CATALOG_UNIT_OF_WORK)
    private readonly unitOfWork: CatalogUnitOfWork<Knex.Transaction>,
    @Inject(CATALOG_VARIANT_CACHE)
    private readonly variantCache: CatalogVariantCache,
    @Inject(CATALOG_EVENT_OUTBOX)
    private readonly outbox: CatalogEventOutbox<Knex.Transaction>,
    @Inject(CATALOG_ID_GENERATOR)
    private readonly createId: () => string = randomUUID,
    @Inject(CATALOG_CLOCK) private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(command: UpdateProductCommand) {
    const result = await this.unitOfWork.execute(async (transaction) => {
      const current = await this.products.findProduct(
        command.productId,
        transaction,
        true,
      );
      if (!current || current.deletedAt) {
        throw new CatalogProductNotFoundError(
          `Product ${command.productId} was not found`,
        );
      }
      const updated = updateProduct(
        current,
        command.input,
        this.now(),
        this.createId,
      );
      const category = await this.products.findCategory(
        updated.categoryId,
        transaction,
      );
      if (!category) {
        throw new CatalogCategoryNotFoundError(
          `Category ${updated.categoryId} was not found`,
        );
      }
      await this.products.updateProduct(updated, transaction);
      await this.outbox.append(
        this.productEvent(
          'ProductUpdated',
          updated,
          category.name,
          command.correlationId,
        ),
        transaction,
      );
      const previousPrices = new Map(
        current.variants.map((variant) => [variant.variantId, variant.price]),
      );
      for (const variant of updated.variants) {
        const oldPrice = previousPrices.get(variant.variantId);
        if (oldPrice !== undefined && oldPrice !== variant.price) {
          await this.outbox.append(
            {
              eventId: this.createId(),
              occurredAt: updated.updatedAt.toISOString(),
              correlationId: command.correlationId ?? this.createId(),
              version: updated.version,
              eventType: 'PriceChanged',
              payload: {
                productId: updated.id,
                variantId: variant.variantId,
                version: updated.version,
                oldPrice,
                newPrice: variant.price,
              },
            },
            transaction,
          );
        }
      }
      return {
        product: updated,
        variantIds: [
          ...current.variants.map((variant) => variant.variantId),
          ...updated.variants.map((variant) => variant.variantId),
        ],
      };
    });
    await this.variantCache.invalidateVariantIds(result.variantIds);
    return result.product;
  }

  private productEvent(
    eventType: 'ProductUpdated',
    product: ReturnType<typeof updateProduct>,
    category: string,
    correlationId?: string,
  ): DomainEvent<'ProductUpdated', ProductEventPayload> {
    return {
      eventId: this.createId(),
      occurredAt: product.updatedAt.toISOString(),
      correlationId: correlationId ?? this.createId(),
      version: product.version,
      eventType,
      payload: {
        productId: product.id,
        version: product.version,
        name: product.name,
        category,
        brand: product.brand,
        variants: product.variants.map(({ variantId, color, size, price }) => ({
          variantId,
          color,
          size,
          price,
        })),
        mainImage: product.mainImage,
      },
    };
  }
}

@Injectable()
@CommandHandler(DeleteProductCommand)
export class DeleteProductHandler {
  constructor(
    @Inject(CATALOG_REPOSITORY)
    private readonly products: CatalogRepository<Knex.Transaction>,
    @Inject(CATALOG_UNIT_OF_WORK)
    private readonly unitOfWork: CatalogUnitOfWork<Knex.Transaction>,
    @Inject(CATALOG_VARIANT_CACHE)
    private readonly variantCache: CatalogVariantCache,
    @Inject(CATALOG_CLOCK) private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(command: DeleteProductCommand): Promise<void> {
    const variantIds = await this.unitOfWork.execute(async (transaction) => {
      const product = await this.products.findProduct(
        command.productId,
        transaction,
        true,
      );
      if (!product || product.deletedAt) {
        throw new CatalogProductNotFoundError(
          `Product ${command.productId} was not found`,
        );
      }
      const deletedAt = this.now();
      await this.products.softDeleteProduct(
        {
          ...product,
          version: product.version + 1,
          updatedAt: deletedAt,
          deletedAt,
        },
        transaction,
      );
      return product.variants.map((variant) => variant.variantId);
    });
    await this.variantCache.invalidateVariantIds(variantIds);
  }
}

@Injectable()
@CommandHandler(CreateCategoryCommand)
export class CreateCategoryHandler {
  constructor(
    @Inject(CATALOG_REPOSITORY)
    private readonly products: CatalogRepository<Knex.Transaction>,
    @Inject(CATALOG_UNIT_OF_WORK)
    private readonly unitOfWork: CatalogUnitOfWork<Knex.Transaction>,
    @Inject(CATALOG_ID_GENERATOR)
    private readonly createId: () => string = randomUUID,
  ) {}

  async execute(command: CreateCategoryCommand): Promise<CatalogCategory> {
    const category = this.category(
      this.createId(),
      command.name,
      command.slug,
      command.parentId ?? null,
    );
    return this.unitOfWork.execute(async (transaction) => {
      if (
        category.parentId &&
        !(await this.products.findCategory(category.parentId, transaction))
      ) {
        throw new CatalogCategoryNotFoundError(
          `Parent category ${category.parentId} was not found`,
        );
      }
      await this.products.insertCategory(category, transaction);
      return category;
    });
  }

  private category(
    id: string,
    name: string,
    slug: string,
    parentId: string | null,
  ): CatalogCategory {
    if (!name.trim() || !slug.trim()) {
      throw new InvalidCatalogCategoryError(
        'Category name and slug are required',
      );
    }
    return { id, name: name.trim(), slug: slug.trim(), parentId };
  }
}

@Injectable()
@CommandHandler(UpdateCategoryCommand)
export class UpdateCategoryHandler {
  constructor(
    @Inject(CATALOG_REPOSITORY)
    private readonly products: CatalogRepository<Knex.Transaction>,
    @Inject(CATALOG_UNIT_OF_WORK)
    private readonly unitOfWork: CatalogUnitOfWork<Knex.Transaction>,
  ) {}

  async execute(command: UpdateCategoryCommand): Promise<CatalogCategory> {
    return this.unitOfWork.execute(async (transaction) => {
      const current = await this.products.findCategory(
        command.categoryId,
        transaction,
      );
      if (!current) {
        throw new CatalogCategoryNotFoundError(
          `Category ${command.categoryId} was not found`,
        );
      }
      const parentId =
        command.parentId === undefined ? current.parentId : command.parentId;
      let ancestorId = parentId;
      while (ancestorId) {
        if (ancestorId === current.id) {
          throw new InvalidCatalogCategoryError(
            'A category cannot be moved below itself',
          );
        }
        const ancestor = await this.products.findCategory(
          ancestorId,
          transaction,
        );
        if (!ancestor) {
          throw new CatalogCategoryNotFoundError(
            `Parent category ${ancestorId} was not found`,
          );
        }
        ancestorId = ancestor.parentId;
      }
      const name =
        command.name === undefined ? current.name : command.name.trim();
      const slug =
        command.slug === undefined ? current.slug : command.slug.trim();
      if (!name || !slug) {
        throw new InvalidCatalogCategoryError(
          'Category name and slug are required',
        );
      }
      const updated = {
        ...current,
        name,
        slug,
        parentId,
      };
      await this.products.updateCategory(updated, transaction);
      return updated;
    });
  }
}

@Injectable()
@CommandHandler(DeleteCategoryCommand)
export class DeleteCategoryHandler {
  constructor(
    @Inject(CATALOG_REPOSITORY)
    private readonly products: CatalogRepository<Knex.Transaction>,
    @Inject(CATALOG_UNIT_OF_WORK)
    private readonly unitOfWork: CatalogUnitOfWork<Knex.Transaction>,
  ) {}

  async execute(command: DeleteCategoryCommand): Promise<void> {
    await this.unitOfWork.execute(async (transaction) => {
      if (
        !(await this.products.findCategory(command.categoryId, transaction))
      ) {
        throw new CatalogCategoryNotFoundError(
          `Category ${command.categoryId} was not found`,
        );
      }
      if (await this.products.categoryInUse(command.categoryId, transaction)) {
        throw new CatalogCategoryInUseError(
          'Category has products or child categories and cannot be deleted',
        );
      }
      await this.products.deleteCategory(command.categoryId, transaction);
    });
  }
}

@Injectable()
@QueryHandler(GetProductQuery)
export class GetProductHandler {
  constructor(
    @Inject(CATALOG_REPOSITORY)
    private readonly products: CatalogRepository<Knex.Transaction>,
  ) {}

  async execute(query: GetProductQuery) {
    const product = await this.products.findProduct(query.productId);
    if (!product || product.deletedAt) {
      throw new CatalogProductNotFoundError(
        `Product ${query.productId} was not found`,
      );
    }
    return product;
  }
}

@Injectable()
@QueryHandler(GetBundleQuery)
export class GetBundleHandler {
  constructor(
    @Inject(CATALOG_REPOSITORY)
    private readonly products: CatalogRepository<Knex.Transaction>,
  ) {}

  async execute(query: GetBundleQuery) {
    const product = await this.products.findProduct(query.productId);
    if (!product || product.deletedAt) {
      throw new CatalogProductNotFoundError(
        `Product ${query.productId} was not found`,
      );
    }
    if (product.productType !== 'BUNDLE') {
      throw new CatalogBundleNotFoundError(
        `Product ${query.productId} is not a bundle`,
      );
    }
    const components: BundleComponent[] =
      await this.products.listBundleComponents(product.id);
    return { product, components };
  }
}

@Injectable()
@QueryHandler(ListProductsQuery)
export class ListProductsHandler {
  constructor(
    @Inject(CATALOG_REPOSITORY)
    private readonly products: CatalogRepository<Knex.Transaction>,
  ) {}

  execute(query: ListProductsQuery) {
    return this.products.listProducts(
      query.categoryId,
      Math.min(Math.max(query.limit, 1), 100),
      Math.max(query.offset, 0),
    );
  }
}

@Injectable()
@QueryHandler(ListCategoriesQuery)
export class ListCategoriesHandler {
  constructor(
    @Inject(CATALOG_REPOSITORY)
    private readonly products: CatalogRepository<Knex.Transaction>,
  ) {}

  execute() {
    return this.products.listCategories();
  }
}
