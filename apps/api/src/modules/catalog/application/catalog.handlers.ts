import { Inject, Injectable } from '@nestjs/common';
import { CommandHandler, QueryHandler } from '@nestjs/cqrs';
import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import type { DomainEvent } from '../../../shared/events/domain-event';
import type { CatalogCategory } from '../domain/category-node';
import { InvalidCatalogCategoryError } from '../domain/category-node';
import { createProduct, updateProduct } from '../domain/product';
import {
  CatalogCategoryInUseError,
  CatalogCategoryNotFoundError,
  CatalogProductNotFoundError,
} from './catalog.errors';
import type {
  CatalogEventOutbox,
  CatalogRepository,
  CatalogUnitOfWork,
} from './catalog.ports';
import {
  CATALOG_CLOCK,
  CATALOG_EVENT_OUTBOX,
  CATALOG_ID_GENERATOR,
  CATALOG_REPOSITORY,
  CATALOG_UNIT_OF_WORK,
} from './catalog.tokens';
import {
  CreateCategoryCommand,
  CreateProductCommand,
  DeleteCategoryCommand,
  DeleteProductCommand,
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
        this.productEvent(
          'ProductCreated',
          product,
          category.name,
          command.correlationId,
        ),
        transaction,
      );
      return product;
    });
  }

  private productEvent(
    eventType: 'ProductCreated',
    product: ReturnType<typeof createProduct>,
    category: string,
    correlationId?: string,
  ): DomainEvent<'ProductCreated', ProductEventPayload> {
    return {
      eventId: this.createId(),
      occurredAt: product.createdAt.toISOString(),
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
@CommandHandler(UpdateProductCommand)
export class UpdateProductHandler {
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

  async execute(command: UpdateProductCommand) {
    return this.unitOfWork.execute(async (transaction) => {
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
      return updated;
    });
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
    @Inject(CATALOG_CLOCK) private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(command: DeleteProductCommand): Promise<void> {
    await this.unitOfWork.execute(async (transaction) => {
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
    });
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
