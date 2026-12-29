import type { Knex } from 'knex';
import type { SearchFacet, SearchItem } from './search.ports';
import type {
  ProductDocument,
  SearchVariant,
} from '../domain/product-document';
import type { NormalizedSearchRequest } from '../domain/search-query';
import type { CursorPage } from '../domain/cursor-page-iterator';

export type CatalogProductProjection = Readonly<{
  productId: string;
  version: number;
  name: string;
  category: string;
  brand: string;
  mainImage: string | null;
  variants: readonly Omit<SearchVariant, 'availableQuantity'>[];
}>;

export type SearchPage = Readonly<{
  items: readonly SearchItem[];
  total: number;
  facets: Readonly<{
    categories: readonly SearchFacet[];
    brands: readonly SearchFacet[];
    colors: readonly SearchFacet[];
    sizes: readonly SearchFacet[];
  }>;
  nextAfter: readonly (number | string)[] | null;
}>;

export interface SearchRepository {
  applyCatalogProduct(
    product: CatalogProductProjection,
    transaction: Knex.Transaction,
  ): Promise<void>;
  applyPriceChange(
    input: {
      productId: string;
      variantId: string;
      version: number;
      newPrice: number;
    },
    transaction: Knex.Transaction,
  ): Promise<void>;
  applyProductDeleted(
    input: { productId: string; version: number },
    transaction: Knex.Transaction,
  ): Promise<void>;
  applyInventoryUpdate(
    input: {
      variantId: string;
      version: number;
      availableQuantity: number;
    },
    transaction: Knex.Transaction,
  ): Promise<void>;
  search(
    request: NormalizedSearchRequest,
    after: readonly (number | string)[] | undefined,
  ): Promise<SearchPage>;
  getPendingDocumentsPage(
    limit: number,
    afterProductId?: string,
  ): Promise<CursorPage<ProductDocument>>;
  markIndexed(productId: string, version: number): Promise<void>;
  requestReindex(): Promise<number>;
}
