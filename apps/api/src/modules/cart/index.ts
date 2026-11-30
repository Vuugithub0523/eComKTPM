// Public API for Cart: export ports and event contracts here.
import type { ModulePort } from '../../shared/modules/module-port';

export type CartPort<TRequest, TResult> = ModulePort<TRequest, TResult>;
