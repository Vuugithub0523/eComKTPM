import { randomUUID } from 'node:crypto';
import type { DomainEvent } from '../../../../shared/events/domain-event';
import type { InventoryPort } from '../../../inventory';
import type { OrderRepository } from '../ports/order.repository';
import type { OrderEventOutbox } from '../ports/order-event-outbox';
import type { OrderUnitOfWork } from '../ports/order-unit-of-work';
import type { CancelOrderCommand } from './cancel-order.command';
import {
  OrderNotFoundError,
  OrderOwnershipError,
} from '../../domain/order.errors';

export class CancelOrderHandler<TTransaction> {
  constructor(
    private readonly inventory: InventoryPort<TTransaction>,
    private readonly orders: OrderRepository<TTransaction>,
    private readonly unitOfWork: OrderUnitOfWork<TTransaction>,
    private readonly outbox: OrderEventOutbox<TTransaction>,
    private readonly createId: () => string = randomUUID,
  ) {}

  async execute(command: CancelOrderCommand): Promise<void> {
    if (!command.orderId || !command.customerId) {
      throw new Error('An order ID and customer ID are required');
    }
    const eventId = this.createId();
    await this.unitOfWork.execute(async (transaction) => {
      const order = await this.orders.findById(command.orderId, transaction);
      if (!order) {
        throw new OrderNotFoundError(command.orderId);
      }
      if (order.snapshot.customerId !== command.customerId) {
        throw new OrderOwnershipError(command.orderId);
      }
      const cancelled = order.transitionTo('CANCELLED');
      await this.inventory.release(command.orderId, transaction);
      await this.orders.save(cancelled, transaction);
      const event: DomainEvent<'OrderCancelled'> = {
        eventId,
        occurredAt: new Date().toISOString(),
        correlationId: command.correlationId ?? this.createId(),
        version: 1,
        eventType: 'OrderCancelled',
        payload: {
          orderId: command.orderId,
          reason: command.reason ?? 'CUSTOMER_REQUEST',
        },
      };
      await this.outbox.append(event, transaction);
    });
  }
}
