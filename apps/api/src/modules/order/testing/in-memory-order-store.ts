import type { DomainEvent } from '../../../shared/events/domain-event';
import type { OrderRepository } from '../application/ports/order.repository';
import type { OrderEventOutbox } from '../application/ports/order-event-outbox';
import type { OrderUnitOfWork } from '../application/ports/order-unit-of-work';
import type { OrderAggregate } from '../domain/order.aggregate';

export type InMemoryOrderTransaction = {
  orders: Map<string, OrderAggregate>;
  events: DomainEvent[];
};

export class InMemoryOrderStore
  implements
    OrderRepository<InMemoryOrderTransaction>,
    OrderUnitOfWork<InMemoryOrderTransaction>,
    OrderEventOutbox<InMemoryOrderTransaction>
{
  private orders = new Map<string, OrderAggregate>();
  private events: DomainEvent[] = [];

  get savedOrders(): ReadonlyArray<OrderAggregate> {
    return [...this.orders.values()];
  }

  get writtenEvents(): ReadonlyArray<DomainEvent> {
    return [...this.events];
  }

  execute<T>(
    work: (transaction: InMemoryOrderTransaction) => Promise<T>,
  ): Promise<T> {
    const transaction: InMemoryOrderTransaction = {
      orders: new Map(this.orders),
      events: [...this.events],
    };
    return work(transaction).then((result) => {
      this.orders = transaction.orders;
      this.events = transaction.events;
      return result;
    });
  }

  async save(
    order: OrderAggregate,
    transaction: InMemoryOrderTransaction,
  ): Promise<void> {
    transaction.orders.set(order.id, order);
  }

  async findById(
    orderId: string,
    transaction?: InMemoryOrderTransaction,
  ): Promise<OrderAggregate | undefined> {
    return (transaction?.orders ?? this.orders).get(orderId);
  }

  async append(
    event: DomainEvent,
    transaction: InMemoryOrderTransaction,
  ): Promise<void> {
    transaction.events.push(event);
  }
}
