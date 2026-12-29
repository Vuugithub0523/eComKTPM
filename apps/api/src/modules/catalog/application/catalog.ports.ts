import type { DomainEvent } from '../../../shared/events/domain-event';
import type { CatalogCategory } from '../domain/category-node';
import type { BundleComponent } from '../domain/bundle';
import type { CatalogProduct } from '../domain/product';

export type VariantView = Readonly<{
  variantId: string;
  productId: string;
  sku: string;
  name: string;
  price: number;
}>;

export interface CatalogPort {
  getVariants(ids: string[]): Promise<VariantView[]>;
}

export interface CatalogVariantCache {
  invalidateVariantIds(ids: readonly string[]): Promise<void>;
}

export interface CatalogRepository<TTransaction> {
  findProduct(
    productId: string,
    transaction?: TTransaction,
    forUpdate?: boolean,
  ): Promise<CatalogProduct | null>;
  listProducts(
    categoryId: string | undefined,
    limit: number,
    offset: number,
  ): Promise<CatalogProduct[]>;
  insertProduct(
    product: CatalogProduct,
    transaction: TTransaction,
  ): Promise<void>;
  updateProduct(
    product: CatalogProduct,
    transaction: TTransaction,
  ): Promise<void>;
  softDeleteProduct(
    product: CatalogProduct,
    transaction: TTransaction,
  ): Promise<void>;
  insertBundleComponents(
    bundleProductId: string,
    components: readonly BundleComponent[],
    transaction: TTransaction,
  ): Promise<void>;
  listBundleComponents(
    bundleProductId: string,
    transaction?: TTransaction,
  ): Promise<BundleComponent[]>;
  findCategory(
    categoryId: string,
    transaction?: TTransaction,
  ): Promise<CatalogCategory | null>;
  listCategories(): Promise<CatalogCategory[]>;
  insertCategory(
    category: CatalogCategory,
    transaction: TTransaction,
  ): Promise<void>;
  updateCategory(
    category: CatalogCategory,
    transaction: TTransaction,
  ): Promise<void>;
  deleteCategory(categoryId: string, transaction: TTransaction): Promise<void>;
  categoryInUse(
    categoryId: string,
    transaction: TTransaction,
  ): Promise<boolean>;
}

export interface CatalogUnitOfWork<TTransaction> {
  execute<T>(work: (transaction: TTransaction) => Promise<T>): Promise<T>;
}

export interface CatalogEventOutbox<TTransaction> {
  append(event: DomainEvent, transaction: TTransaction): Promise<void>;
}
