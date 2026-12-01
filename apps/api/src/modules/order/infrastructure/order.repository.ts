import type { Knex } from 'knex';
import type { OrderRepository } from '../application/ports/order.repository';
import { OrderAggregate, type OrderSnapshot } from '../domain/order.aggregate';
import type { OrderStatus } from '../domain/order-state';

type OrderRow = {
  id: string;
  status: OrderStatus;
  created_at: Date | string;
};

type SnapshotRow = {
  snapshot: OrderSnapshot | string;
};

type OrderItemRow = {
  variant_id: string;
  quantity: number;
  unit_price: number | string;
  line_total: number | string;
};

export class KnexOrderRepository implements OrderRepository<Knex.Transaction> {
  constructor(private readonly knex: Knex) {}

  async save(
    order: OrderAggregate,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction
      .withSchema('order')
      .table('orders')
      .insert({
        id: order.id,
        customer_id: order.snapshot.customerId,
        status: order.status,
        payment_method: order.snapshot.paymentMethod,
        total: order.snapshot.total,
        currency: order.snapshot.currency,
        created_at: order.snapshot.createdAt,
        updated_at: transaction.fn.now(),
      })
      .onConflict('id')
      .merge({
        status: order.status,
        updated_at: transaction.fn.now(),
      });

    await transaction
      .withSchema('order')
      .table('order_items')
      .where('order_id', order.id)
      .delete();
    await transaction
      .withSchema('order')
      .table('order_items')
      .insert(
        order.snapshot.items.map((item) => ({
          order_id: order.id,
          variant_id: item.variantId,
          quantity: item.quantity,
          unit_price: item.unitPrice,
          line_total: item.lineTotal,
        })),
      );

    await transaction
      .withSchema('order')
      .table('order_snapshots')
      .insert({
        order_id: order.id,
        snapshot: JSON.stringify(order.snapshot),
      })
      .onConflict('order_id')
      .merge({ snapshot: JSON.stringify(order.snapshot) });
  }

  async findById(
    orderId: string,
    transaction?: Knex.Transaction,
  ): Promise<OrderAggregate | undefined> {
    const query = transaction ?? this.knex;
    const order = await query
      .withSchema('order')
      .table<OrderRow>('orders')
      .select('id', 'status', 'created_at')
      .where('id', orderId)
      .first();
    if (!order) {
      return undefined;
    }

    const snapshotRow = await query
      .withSchema('order')
      .table<SnapshotRow>('order_snapshots')
      .select('snapshot')
      .where('order_id', orderId)
      .first();
    if (!snapshotRow) {
      throw new Error(`Order ${orderId} is missing its required snapshot`);
    }

    const snapshot =
      typeof snapshotRow.snapshot === 'string'
        ? (JSON.parse(snapshotRow.snapshot) as OrderSnapshot)
        : snapshotRow.snapshot;
    const items = await query
      .withSchema('order')
      .table<OrderItemRow>('order_items')
      .select('variant_id', 'quantity', 'unit_price', 'line_total')
      .where('order_id', orderId)
      .orderBy('variant_id');

    const restoredSnapshot: OrderSnapshot = {
      ...snapshot,
      items: items.map((item) => ({
        variantId: item.variant_id,
        quantity: item.quantity,
        unitPrice: Number(item.unit_price),
        lineTotal: Number(item.line_total),
      })),
      createdAt:
        order.created_at instanceof Date
          ? order.created_at.toISOString()
          : new Date(order.created_at).toISOString(),
    };
    return OrderAggregate.rehydrate(order.id, restoredSnapshot, order.status);
  }
}
