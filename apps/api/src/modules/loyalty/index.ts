// Public API for Loyalty: export ports and event contracts here.
import type { ModulePort } from '../../shared/modules/module-port';

export type LoyaltyPort<TRequest, TResult> = ModulePort<TRequest, TResult>;
export type { MemberTierChanged } from '../../shared/events/contracts';
