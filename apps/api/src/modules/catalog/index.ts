// Public API for Catalog: export ports and event contracts here.
import type { ProductEventPayload } from '../../shared/events/contracts';

export type VariantView = Readonly<{
  variantId: string;
  productId: string;
  sku: string;
  name: string;
  listPrice: number;
  currency: string;
}>;

export interface CatalogPort {
  getVariants(ids: string[]): Promise<VariantView[]>;
  listSearchableProducts(
    cursor: string | null,
    limit: number,
  ): Promise<{
    items: readonly ProductEventPayload[];
    nextCursor: string | null;
  }>;
  /** Returns every product state so Search can reconcile stale archived docs. */
  listProductsForReindex(
    cursor: string | null,
    limit: number,
  ): Promise<{
    items: readonly ProductEventPayload[];
    nextCursor: string | null;
  }>;
}

export { CATALOG_PORT } from './catalog.tokens';

export type {
  ProductCreated,
  ProductUpdated,
} from '../../shared/events/contracts';

// Exposed so other bounded contexts can wire the module without importing its internals.
export { CatalogModule } from './catalog.module';
