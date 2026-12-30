import type { DomainEvent } from '../../../../shared/events/domain-event';
import type { CategorySnapshot } from '../../domain/category';
import type { Product } from '../../domain/product';

export type ProductPage = Readonly<{
  items: readonly Product[];
  nextCursor: string | null;
}>;

export interface ProductRepository<TTransaction = unknown> {
  findById(id: string, transaction?: TTransaction): Promise<Product | null>;
  findBySlug(slug: string): Promise<Product | null>;
  findByVariantIds(variantIds: readonly string[]): Promise<Product[]>;
  skuExists(
    skus: readonly string[],
    transaction?: TTransaction,
  ): Promise<boolean>;
  /** Inserts a new aggregate (version 1). */
  insert(product: Product, transaction: TTransaction): Promise<void>;
  /**
   * Replaces an aggregate using optimistic concurrency on `expectedVersion`.
   * Must throw StaleProductVersionError when the stored version differs.
   */
  update(
    product: Product,
    expectedVersion: number,
    transaction: TTransaction,
  ): Promise<void>;
  /** Cursor over product IDs ordered by (updated_at, id); used for reindex. */
  listPage(cursor: string | null, limit: number): Promise<ProductPage>;
  listActivePage(cursor: string | null, limit: number): Promise<ProductPage>;
}

export interface CategoryRepository<TTransaction = unknown> {
  findAll(): Promise<CategorySnapshot[]>;
  findById(id: string): Promise<CategorySnapshot | null>;
  slugExists(slug: string, exceptId?: string): Promise<boolean>;
  insert(category: CategorySnapshot, transaction: TTransaction): Promise<void>;
  update(category: CategorySnapshot, transaction: TTransaction): Promise<void>;
  delete(id: string, transaction: TTransaction): Promise<void>;
  countProducts(categoryId: string): Promise<number>;
  countChildren(categoryId: string): Promise<number>;
}

export interface CatalogUnitOfWork<TTransaction = unknown> {
  execute<T>(work: (transaction: TTransaction) => Promise<T>): Promise<T>;
}

export interface CatalogEventOutbox<TTransaction = unknown> {
  append(event: DomainEvent, transaction: TTransaction): Promise<void>;
}

export interface Clock {
  now(): string;
}
