import type { Knex } from 'knex';
import type { MemberTierPort, MemberTierSnapshot } from '../../loyalty';

export class PricingMemberTierAdapter implements MemberTierPort {
  constructor(private readonly knex: Knex) {}

  async getMemberTier(userId: string): Promise<MemberTierSnapshot> {
    const row = await this.knex
      .withSchema('pricing')
      .table('member_tier_projection')
      .where({ user_id: userId })
      .first();
    if (!row) {
      return {
        userId,
        tier: 3,
        cumulativeSpend: 0,
        changedAt: '1970-01-01T00:00:00.000Z',
      };
    }
    return {
      userId,
      tier: Number(row.tier) as MemberTierSnapshot['tier'],
      cumulativeSpend: Number(row.cumulative_spend),
      changedAt:
        row.changed_at instanceof Date
          ? row.changed_at.toISOString()
          : new Date(row.changed_at).toISOString(),
    };
  }
}
