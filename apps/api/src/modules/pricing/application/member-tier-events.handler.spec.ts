import type { DomainEvent } from '../../../shared/events/domain-event';
import { MemberTierEventsHandler } from './member-tier-events.handler';

describe('MemberTierEventsHandler', () => {
  it('maps a new zero-spend member to Bronze tier 3 despite the legacy PDF mapping', async () => {
    const raw = jest.fn().mockResolvedValue(undefined);
    const handler = new MemberTierEventsHandler();
    const event: DomainEvent<'UserRegistered'> = {
      eventId: 'event-1',
      occurredAt: '2026-12-08T00:00:00.000Z',
      correlationId: 'correlation-1',
      version: 1,
      eventType: 'UserRegistered',
      payload: { userId: 'member-1', initialTier: 0, cumulativeSpend: 25_000 },
    };

    await handler.handle(event, { raw } as never);

    expect(raw).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO pricing.member_tier_projection'),
      ['member-1', 3, 0, '2026-12-08T00:00:00.000Z'],
    );
  });
});
