import type { Knex } from 'knex';
import type { DomainEvent } from '../../../shared/events/domain-event';
import {
  PricingEventsHandler,
  type PricingEventOperations,
} from './pricing-events.handler';

describe('PricingEventsHandler', () => {
  const transaction = {} as Knex.Transaction;
  const createPricing = (): jest.Mocked<PricingEventOperations> => ({
    saveMemberTier: jest.fn().mockResolvedValue(undefined),
    attachHeldVouchers: jest.fn().mockResolvedValue(undefined),
    releaseOrderVouchers: jest.fn().mockResolvedValue(undefined),
    recordPriceVersion: jest.fn().mockResolvedValue(undefined),
  });
  const createEvent = (
    eventType: string,
    payload: Readonly<Record<string, unknown>>,
  ): DomainEvent => ({
    eventId: 'event-1',
    occurredAt: '2026-01-01T00:00:00.000Z',
    correlationId: 'correlation-1',
    version: 3,
    eventType,
    payload,
  });

  it('projects registered and changed member tiers with event versions', async () => {
    const pricing = createPricing();
    const handler = new PricingEventsHandler(pricing);

    await handler.handle(
      createEvent('UserRegistered', {
        userId: 'user-1',
        initialTier: 3,
      }),
      transaction,
    );
    await handler.handle(
      createEvent('MemberTierChanged', {
        userId: 'user-1',
        newTier: 1,
      }),
      transaction,
    );

    expect(pricing.saveMemberTier).toHaveBeenNthCalledWith(
      1,
      'user-1',
      3,
      3,
      transaction,
    );
    expect(pricing.saveMemberTier).toHaveBeenNthCalledWith(
      2,
      'user-1',
      1,
      3,
      transaction,
    );
  });

  it('does not attach a voucher to OrderCreated without a voucher field', async () => {
    const pricing = createPricing();
    const handler = new PricingEventsHandler(pricing);

    await handler.handle(
      createEvent('OrderCreated', {
        orderId: 'order-1',
        customerId: 'user-1',
      }),
      transaction,
    );

    expect(pricing.attachHeldVouchers).not.toHaveBeenCalled();
  });

  it('associates explicit voucher codes and releases them on cancellation', async () => {
    const pricing = createPricing();
    const handler = new PricingEventsHandler(pricing);

    await handler.handle(
      createEvent('OrderCreated', {
        orderId: 'order-1',
        customerId: 'user-1',
        voucherCodes: ['WELCOME10'],
      }),
      transaction,
    );
    await handler.handle(
      createEvent('OrderCancelled', { orderId: 'order-1' }),
      transaction,
    );

    expect(pricing.attachHeldVouchers).toHaveBeenCalledWith(
      'user-1',
      'order-1',
      new Date('2026-01-01T00:00:00.000Z'),
      ['WELCOME10'],
      transaction,
    );
    expect(pricing.releaseOrderVouchers).toHaveBeenCalledWith(
      'order-1',
      transaction,
    );
  });
});
