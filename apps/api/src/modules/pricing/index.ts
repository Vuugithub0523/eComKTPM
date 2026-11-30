// Public API for Pricing: export ports and event contracts here.
import type { ModulePort } from '../../shared/modules/module-port';

export type PricingPort<TRequest, TResult> = ModulePort<TRequest, TResult>;
export type { PriceChanged } from '../../shared/events/contracts';
