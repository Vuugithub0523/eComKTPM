// Public API for Catalog: export ports and event contracts here.

export { CatalogModule } from './catalog.module';
export { CATALOG_PORT } from './application/catalog.tokens';

export type { CatalogPort, VariantView } from './application/catalog.ports';

export type {
  ProductCreated,
  ProductUpdated,
  PriceChanged,
} from '../../shared/events/contracts';
