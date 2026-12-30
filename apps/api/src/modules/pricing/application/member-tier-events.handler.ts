import type { Knex } from 'knex';
import type { DomainEvent } from '../../../shared/events/domain-event';

function validTier(value: unknown): value is 0 | 1 | 2 | 3 {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

export class MemberTierEventsHandler {
  async handle(
    event: DomainEvent,
    transaction: Knex.Transaction,
  ): Promise<void> {
    const payload = event.payload;
    const userId =
      typeof payload.userId === 'string' ? payload.userId : undefined;
    if (!userId) return;
    let tier: unknown;
    if (event.eventType === 'UserRegistered') {
      // The current project rule maps zero spend to Bronze (tier 3). Ignore
      // the older PDF's conflicting initialTier=0 convention until Identity
      // publishes its aligned versioned event contract.
      tier = 3;
    } else {
      tier = payload.newTier;
    }
    if (!validTier(tier)) return;
    const cumulativeSpend =
      event.eventType === 'UserRegistered' ? 0 : (payload.cumulativeSpend ?? 0);
    if (
      typeof cumulativeSpend !== 'number' ||
      !Number.isFinite(cumulativeSpend) ||
      cumulativeSpend < 0
    )
      return;
    const changedAt = new Date(event.occurredAt);
    if (!Number.isFinite(changedAt.getTime())) return;
    await transaction.raw(
      `INSERT INTO pricing.member_tier_projection (user_id, tier, cumulative_spend, changed_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET tier = EXCLUDED.tier, cumulative_spend = EXCLUDED.cumulative_spend, changed_at = EXCLUDED.changed_at
       WHERE pricing.member_tier_projection.changed_at <= EXCLUDED.changed_at`,
      [userId, tier, cumulativeSpend, changedAt.toISOString()],
    );
  }
}
