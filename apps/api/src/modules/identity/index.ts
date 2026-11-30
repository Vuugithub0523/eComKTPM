// Public API for Identity: export ports and event contracts here.
import type { ModulePort } from '../../shared/modules/module-port';

export type IdentityPort<TRequest, TResult> = ModulePort<TRequest, TResult>;
