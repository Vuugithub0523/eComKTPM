import type { DomainEvent } from '../../../../shared/events/domain-event';
import { InMemoryInventoryPort } from '../../../inventory/testing/in-memory-inventory-port';
import { OrderAggregate } from '../../domain/order.aggregate';
import {
  InMemoryOrderStore,
  type InMemoryOrderTransaction,
} from '../../testing/in-memory-order-store';
import { OrderPaymentEventsHandler } from './payment-events.handler';

const snapshot = {
  customerId: 'user-1',
  items: [
    {
      variantId: 'variant-1',
      quantity: 2,
      unitPrice: 125_000,
      lineTotal: 250_000,
    },
  ],
  shippingAddress: {
    recipient: 'Customer',
    line1: '1 Main Street',
    city: 'Hanoi',
    country: 'VN',
  },
  paymentMethod: 'VNPAY' as const,
  subtotal: 250_000,
  discount: 0,
  total: 250_000,
  currency: 'VND',
  createdAt: '2026-12-01T00:00:00.000Z',
};

const succeeded = (): DomainEvent<'PaymentSucceeded'> => ({
  eventId: 'event-payment-succeeded',
  occurredAt: '2026-12-01T00:05:00.000Z',
  correlationId: 'trace-payment',
  version: 1,
  eventType: 'PaymentSucceeded',
  payload: {
    orderId: 'order-1',
    userId: 'user-1',
    paymentId: 'payment-1',
    amount: 250_000,
    paidAt: '2026-12-01T00:05:00.000Z',
  },
});

const failed = (): DomainEvent<'PaymentFailed'> => ({
  eventId: 'event-payment-failed',
  occurredAt: '2026-12-01T00:05:00.000Z',
  correlationId: 'trace-payment',
  version: 1,
  eventType: 'PaymentFailed',
  payload: {
    orderId: 'order-1',
    userId: 'user-1',
    reasonCode: 'GATEWAY_UNAVAILABLE',
  },
});

describe('OrderPaymentEventsHandler', () => {
  let store: InMemoryOrderStore;
  let inventory: InMemoryInventoryPort;
  let handler: OrderPaymentEventsHandler<InMemoryOrderTransaction>;
  let order: OrderAggregate;

  beforeEach(async () => {
    store = new InMemoryOrderStore();
    inventory = new InMemoryInventoryPort({ 'variant-1': 5 });
    order = OrderAggregate.rehydrate('order-1', snapshot, 'PENDING');
    handler = new OrderPaymentEventsHandler(inventory, store, store);
    await store.execute(async (transaction) => {
      await inventory.reserve(
        order.id,
        order.snapshot.items.map((item) => ({
          variantId: item.variantId,
          qty: item.quantity,
        })),
        transaction,
      );
      await store.save(order, transaction);
    });
  });

  it('confirms a pending order once when payment succeeds', async () => {
    await store.execute((transaction) =>
      handler.handle(succeeded(), transaction),
    );
    await store.execute((transaction) =>
      handler.handle(succeeded(), transaction),
    );

    expect((await store.findById('order-1'))?.status).toBe('CONFIRMED');
    expect(store.writtenEvents.map((event) => event.eventType)).toEqual([
      'OrderConfirmed',
    ]);
    expect(inventory.available('variant-1')).toBe(3);
  });

  it('cancels the order and releases stock when payment fails', async () => {
    await store.execute((transaction) => handler.handle(failed(), transaction));

    expect((await store.findById('order-1'))?.status).toBe('CANCELLED');
    expect(inventory.available('variant-1')).toBe(5);
    expect(store.writtenEvents).toHaveLength(1);
    expect(store.writtenEvents[0]).toMatchObject({
      eventType: 'OrderCancelled',
      payload: { orderId: 'order-1', reason: 'PAYMENT_FAILED' },
    });
  });

  it('ignores payment events for an order owned by another customer', async () => {
    const foreign = {
      ...succeeded(),
      payload: { ...succeeded().payload, userId: 'another-user' },
    };

    await store.execute((transaction) => handler.handle(foreign, transaction));

    expect((await store.findById('order-1'))?.status).toBe('PENDING');
    expect(store.writtenEvents).toHaveLength(0);
  });
});
