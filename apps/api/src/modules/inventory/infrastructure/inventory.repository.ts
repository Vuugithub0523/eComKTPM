import type { Knex } from 'knex';
import type { InventoryItem } from '..';
import { InsufficientStockError } from '../domain/insufficient-stock.error';
import type { InventoryRepository } from '../application/inventory.service';

type ReservationRow = {
  variant_id: string;
  quantity: number;
};

type StockRow = {
  on_hand: number;
  reserved_quantity: number;
};

export class KnexInventoryRepository implements InventoryRepository<Knex.Transaction> {
  constructor(private readonly knex: Knex) {}

  async reserve(
    orderId: string,
    items: InventoryItem[],
    transaction?: Knex.Transaction,
  ): Promise<void> {
    const reserveIn = async (trx: Knex.Transaction): Promise<void> => {
      const existing = await trx
        .withSchema('inventory')
        .table<ReservationRow>('reservations')
        .select('variant_id', 'quantity')
        .where('order_id', orderId)
        .andWhere('status', 'reserved');

      if (existing.length > 0) {
        const sameReservation =
          existing.length === items.length &&
          items.every((item) =>
            existing.some(
              (row) =>
                row.variant_id === item.variantId && row.quantity === item.qty,
            ),
          );
        if (sameReservation) {
          return;
        }
        throw new Error(`Order ${orderId} already has a different reservation`);
      }

      for (const item of items) {
        const updated = await trx
          .withSchema('inventory')
          .table('stock_items')
          .where('variant_id', item.variantId)
          .andWhereRaw('on_hand - reserved_quantity >= ?', [item.qty])
          .update({
            reserved_quantity: trx.raw('reserved_quantity + ?', [item.qty]),
            updated_at: trx.fn.now(),
          });

        if (updated !== 1) {
          const stock = await trx
            .withSchema('inventory')
            .table<StockRow>('stock_items')
            .select('on_hand', 'reserved_quantity')
            .where('variant_id', item.variantId)
            .first();
          const available = stock ? stock.on_hand - stock.reserved_quantity : 0;
          throw new InsufficientStockError(item.variantId, item.qty, available);
        }

        await trx.withSchema('inventory').table('reservations').insert({
          order_id: orderId,
          variant_id: item.variantId,
          quantity: item.qty,
          status: 'reserved',
        });
      }
    };

    if (transaction) {
      await reserveIn(transaction);
      return;
    }
    await this.knex.transaction(reserveIn);
  }

  async release(
    orderId: string,
    transaction?: Knex.Transaction,
  ): Promise<void> {
    const releaseIn = async (trx: Knex.Transaction): Promise<void> => {
      const reservations = await trx
        .withSchema('inventory')
        .table<ReservationRow>('reservations')
        .select('variant_id', 'quantity')
        .where('order_id', orderId)
        .andWhere('status', 'reserved')
        .forUpdate();

      for (const reservation of reservations) {
        await trx
          .withSchema('inventory')
          .table('stock_items')
          .where({ variant_id: reservation.variant_id })
          .update({
            reserved_quantity: trx.raw('reserved_quantity - ?', [
              reservation.quantity,
            ]),
            updated_at: trx.fn.now(),
          });
      }

      await trx
        .withSchema('inventory')
        .table('reservations')
        .where('order_id', orderId)
        .andWhere('status', 'reserved')
        .update({ status: 'released', released_at: trx.fn.now() });
    };

    if (transaction) {
      await releaseIn(transaction);
      return;
    }
    await this.knex.transaction(releaseIn);
  }
}
