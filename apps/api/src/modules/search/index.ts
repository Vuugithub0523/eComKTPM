// Public API for Search: export ports and event contracts here.
import type { ModulePort } from '../../shared/modules/module-port';

export type SearchPort<TRequest, TResult> = ModulePort<TRequest, TResult>;
