// Public API for Catalog: export ports and event contracts here.

export type VariantView = Readonly<{
  variantId: string;
  productId: string;
  sku: string;
  name: string;
}>;

export interface CatalogPort {
  getVariants(ids: string[]): Promise<VariantView[]>;
}

export type {
  ProductCreated,
  ProductUpdated,
} from '../../shared/events/contracts';
