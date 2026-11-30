// Public API for Inventory: export ports and event contracts here.
import type { ModulePort } from '../../shared/modules/module-port';

export type InventoryPort<TRequest, TResult> = ModulePort<TRequest, TResult>;
