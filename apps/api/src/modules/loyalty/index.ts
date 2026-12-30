// Public API for Loyalty: export ports and event contracts here.
import type { ModulePort } from '../../shared/modules/module-port';

export type LoyaltyPort<TRequest, TResult> = ModulePort<TRequest, TResult>;
export type {
  MemberTierChanged,
  MemberTierChangedPayload,
} from '../../shared/events/contracts';

/** Numeric order is defined by the current project owner: 0 is highest. */
export type MemberTier = 0 | 1 | 2 | 3;
export type MemberTierSnapshot = Readonly<{
  userId: string;
  tier: MemberTier;
  cumulativeSpend: number;
  changedAt: string;
}>;
export interface MemberTierPort {
  getMemberTier(userId: string): Promise<MemberTierSnapshot>;
}
export const MEMBER_TIER_PORT = Symbol('MEMBER_TIER_PORT');
