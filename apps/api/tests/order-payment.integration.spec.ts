import 'ts-node/register';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import knexFactory, { type Knex } from 'knex';
import type { DomainEvent } from '../src/shared/events/domain-event';
import { runModuleMigrations } from '../src/shared/migrations/run-migrations';
import { OutboxWriter } from '../src/shared/messaging/outbox/outbox-writer';
import { InventoryService } from '../src/modules/inventory/application/inventory.service';
import { KnexInventoryRepository } from '../src/modules/inventory/infrastructure/inventory.repository';
import { OrderPaymentEventsHandler } from '../src/modules/order/application/consumers/payment-events.handler';
import { OrderAggregate } from '../src/modules/order/domain/order.aggregate';
import { KnexOrderEventOutbox } from '../src/modules/order/infrastructure/order-event-outbox';
import { KnexOrderRepository } from '../src/modules/order/infrastructure/order.repository';
import type { RefundPaymentHandler } from '../src/modules/payment/application/commands/refund-payment.handler';
import { StartPaymentHandler } from '../src/modules/payment/application/commands/start-payment.handler';
import { PaymentOrderEventsHandler } from '../src/modules/payment/application/consumers/order-events.handler';
import { CodStrategy } from '../src/modules/payment/application/strategies/cod.strategy';
import { PaymentStrategyFactory } from '../src/modules/payment/application/strategies/payment-strategy.factory';
import { KnexPaymentEventOutbox } from '../src/modules/payment/infrastructure/payment-event-outbox';
import { KnexPaymentRepository } from '../src/modules/payment/infrastructure/payment.repository';
import { KnexPaymentUnitOfWork } from '../src/modules/payment/infrastructure/payment-unit-of-work';

jest.setTimeout(300_000);

const orderId = '11111111-1111-4111-8111-111111111111';

const orderSnapshot = {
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
  paymentMethod: 'COD' as const,
  subtotal: 250_000,
  discount: 0,
  total: 250_000,
  currency: 'VND',
  createdAt: '2026-12-01T00:00:00.000Z',
};

const orderCreated = (): DomainEvent<'OrderCreated'> => ({
  eventId: '22222222-2222-4222-8222-222222222222',
  occurredAt: '2026-12-01T00:00:00.000Z',
  correlationId: 'trace-checkout',
  version: 1,
  eventType: 'OrderCreated',
  payload: {
    orderId,
    customerId: 'user-1',
    status: 'PENDING',
    paymentMethod: 'COD',
    total: 250_000,
    currency: 'VND',
    items: orderSnapshot.items,
  },
});

const paymentSucceeded = (
  paymentId: string,
): DomainEvent<'PaymentSucceeded'> => ({
  eventId: '33333333-3333-4333-8333-333333333333',
  occurredAt: '2026-12-01T00:05:00.000Z',
  correlationId: 'trace-payment',
  version: 1,
  eventType: 'PaymentSucceeded',
  payload: {
    orderId,
    userId: 'user-1',
    paymentId,
    amount: 250_000,
    paidAt: '2026-12-01T00:05:00.000Z',
  },
});

const paymentFailed = (): DomainEvent<'PaymentFailed'> => ({
  eventId: '44444444-4444-4444-8444-444444444444',
  occurredAt: '2026-12-01T00:05:00.000Z',
  correlationId: 'trace-payment',
  version: 1,
  eventType: 'PaymentFailed',
  payload: {
    orderId,
    userId: 'user-1',
    reasonCode: 'GATEWAY_UNAVAILABLE',
  },
});

describe('Order and payment event choreography', () => {
  let postgres: StartedPostgreSqlContainer;
  let knex: Knex;
  let payments: KnexPaymentRepository;
  let paymentEvents: PaymentOrderEventsHandler<Knex.Transaction>;
  let orderEvents: OrderPaymentEventsHandler<Knex.Transaction>;
  let orders: KnexOrderRepository;
  let inventory: InventoryService<Knex.Transaction>;

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('ecom')
      .withUsername('choreography-test')
      .withPassword('choreography-test-password')
      .withStartupTimeout(180_000)
      .start();
    knex = knexFactory({
      client: 'pg',
      connection: postgres.getConnectionUri(),
    });
    await runModuleMigrations(knex);

    payments = new KnexPaymentRepository(knex);
    orders = new KnexOrderRepository(knex);
    inventory = new InventoryService(new KnexInventoryRepository(knex));
    const paymentOutbox = new KnexPaymentEventOutbox(new OutboxWriter());
    const orderOutbox = new KnexOrderEventOutbox(new OutboxWriter());
    const startPayment = new StartPaymentHandler(
      new PaymentStrategyFactory([new CodStrategy()]),
      payments,
      new KnexPaymentUnitOfWork(knex),
      paymentOutbox,
    );
    paymentEvents = new PaymentOrderEventsHandler(payments, startPayment, {
      execute: async () => undefined,
    } as unknown as RefundPaymentHandler<Knex.Transaction>);
    orderEvents = new OrderPaymentEventsHandler(inventory, orders, orderOutbox);
  });

  afterAll(async () => {
    await knex?.destroy();
    await postgres?.stop();
  });

  beforeEach(async () => {
    await knex.raw(
      'TRUNCATE TABLE payment.refunds, payment.payments, payment.outbox, payment.processed_events, "order".order_snapshots, "order".order_items, "order".orders, "order".outbox, "order".processed_events, inventory.reservations, inventory.stock_items CASCADE',
    );
    await knex
      .withSchema('inventory')
      .table('stock_items')
      .insert({ variant_id: 'variant-1', on_hand: 5 });
    await knex.transaction((transaction) =>
      orders.save(
        OrderAggregate.rehydrate(orderId, orderSnapshot, 'PENDING'),
        transaction,
      ),
    );
  });

  it('creates one payment from OrderCreated and confirms the order on success', async () => {
    await paymentEvents.handle(orderCreated());
    await paymentEvents.handle(orderCreated());

    const paymentRows = await knex
      .withSchema('payment')
      .table('payments')
      .where('order_id', orderId);
    expect(paymentRows).toHaveLength(1);
    expect(paymentRows[0]).toMatchObject({ method: 'COD', status: 'PENDING' });
    expect(Number(paymentRows[0]?.amount)).toBe(250_000);

    await knex.transaction((transaction) =>
      orderEvents.handle(
        paymentSucceeded(paymentRows[0]!.id as string),
        transaction,
      ),
    );

    const order = await orders.findById(orderId);
    const events = await knex
      .withSchema('order')
      .table('outbox')
      .select('event_type', 'payload');
    expect(order?.status).toBe('CONFIRMED');
    expect(events.map((event) => event.event_type)).toEqual(['OrderConfirmed']);
  });

  it('cancels the order and releases its reservation on payment failure', async () => {
    await knex.transaction((transaction) =>
      inventory.reserve(
        orderId,
        [{ variantId: 'variant-1', qty: 2 }],
        transaction,
      ),
    );

    await knex.transaction((transaction) =>
      orderEvents.handle(paymentFailed(), transaction),
    );

    const order = await orders.findById(orderId);
    const stock = await knex
      .withSchema('inventory')
      .table('stock_items')
      .where('variant_id', 'variant-1')
      .first();
    const reservation = await knex
      .withSchema('inventory')
      .table('reservations')
      .where('order_id', orderId)
      .first();
    expect(order?.status).toBe('CANCELLED');
    expect(stock?.reserved_quantity).toBe(0);
    expect(reservation?.status).toBe('released');
  });
});
