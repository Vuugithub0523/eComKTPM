// Public API for Catalog: export ports and event contracts here.
import type { ModulePort } from '../../shared/modules/module-port';

export type CatalogPort<TRequest, TResult> = ModulePort<TRequest, TResult>;
export type {
  ProductCreated,
  ProductUpdated,
} from '../../shared/events/contracts';
