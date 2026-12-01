import type { InventoryItem, InventoryPort } from '..';
import { InsufficientStockError } from '../domain/insufficient-stock.error';

export class InMemoryInventoryPort<
  TTransaction = unknown,
> implements InventoryPort<TTransaction> {
  private readonly stock = new Map<string, number>();
  private readonly reservations = new Map<string, Map<string, number>>();

  constructor(initialStock: Readonly<Record<string, number>> = {}) {
    for (const [variantId, quantity] of Object.entries(initialStock)) {
      this.setStock(variantId, quantity);
    }
  }

  setStock(variantId: string, quantity: number): void {
    if (!variantId || !Number.isInteger(quantity) || quantity < 0) {
      throw new Error(
        'Stock must have a variant ID and non-negative integer quantity',
      );
    }
    this.stock.set(variantId, quantity);
  }

  available(variantId: string): number {
    const onHand = this.stock.get(variantId);
    if (onHand === undefined) {
      throw new Error(`No stock configured for variant ${variantId}`);
    }
    const reserved = [...this.reservations.values()].reduce(
      (total, reservation) => total + (reservation.get(variantId) ?? 0),
      0,
    );
    return onHand - reserved;
  }

  async reserve(
    orderId: string,
    items: InventoryItem[],
    _transaction?: TTransaction,
  ): Promise<void> {
    const existing = this.reservations.get(orderId);
    if (existing) {
      if (
        existing.size === items.length &&
        items.every((item) => existing.get(item.variantId) === item.qty)
      ) {
        return;
      }
      throw new Error(`Order ${orderId} already has a different reservation`);
    }

    const pending = new Map<string, number>();
    for (const item of items) {
      const available = this.available(item.variantId);
      if (!Number.isInteger(item.qty) || item.qty <= 0) {
        throw new Error('Reservation quantity must be a positive integer');
      }
      if (item.qty > available) {
        throw new InsufficientStockError(item.variantId, item.qty, available);
      }
      pending.set(item.variantId, item.qty);
    }
    this.reservations.set(orderId, pending);
  }

  async release(orderId: string, _transaction?: TTransaction): Promise<void> {
    this.reservations.delete(orderId);
  }
}
