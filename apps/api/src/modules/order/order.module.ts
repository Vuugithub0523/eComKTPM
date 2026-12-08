import { Module } from '@nestjs/common';
import type { Knex } from 'knex';
import { KNEX } from '../../shared/database/database.module';
import {
  INVENTORY_PORT,
  InventoryModule,
  type InventoryPort,
} from '../inventory';
import { OrderPaymentEventsHandler } from './application/consumers/payment-events.handler';
import { KnexOrderEventOutbox } from './infrastructure/order-event-outbox';
import { KnexOrderRepository } from './infrastructure/order.repository';
import { KnexOrderUnitOfWork } from './infrastructure/order-unit-of-work';
import { OrderPaymentConsumer } from './infrastructure/consumers/order-payment.consumer';
import {
  ORDER_EVENT_OUTBOX,
  ORDER_PAYMENT_EVENTS_HANDLER,
  ORDER_REPOSITORY,
  ORDER_UNIT_OF_WORK,
} from './order.tokens';

@Module({
  imports: [InventoryModule],
  providers: [
    {
      provide: ORDER_REPOSITORY,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexOrderRepository(knex),
    },
    {
      provide: ORDER_UNIT_OF_WORK,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexOrderUnitOfWork(knex),
    },
    {
      provide: ORDER_EVENT_OUTBOX,
      useFactory: () => new KnexOrderEventOutbox(),
    },
    {
      provide: ORDER_PAYMENT_EVENTS_HANDLER,
      inject: [INVENTORY_PORT, ORDER_REPOSITORY, ORDER_EVENT_OUTBOX],
      useFactory: (
        inventory: InventoryPort<Knex.Transaction>,
        orders: KnexOrderRepository,
        outbox: KnexOrderEventOutbox,
      ) =>
        new OrderPaymentEventsHandler<Knex.Transaction>(
          inventory,
          orders,
          outbox,
        ),
    },
    OrderPaymentConsumer,
  ],
  exports: [ORDER_REPOSITORY, ORDER_UNIT_OF_WORK, ORDER_EVENT_OUTBOX],
})
export class OrderModule {}
