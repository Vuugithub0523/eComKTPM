import type { OrderAggregate } from '../../domain/order.aggregate';

export interface OrderRepository<TTransaction> {
  save(order: OrderAggregate, transaction: TTransaction): Promise<void>;
  findById(
    orderId: string,
    transaction?: TTransaction,
  ): Promise<OrderAggregate | undefined>;
}
