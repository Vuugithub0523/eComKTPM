import type { InventoryItem, InventoryPort } from '..';

export interface InventoryRepository<TTransaction> {
  reserve(
    orderId: string,
    items: InventoryItem[],
    transaction?: TTransaction,
  ): Promise<void>;
  release(orderId: string, transaction?: TTransaction): Promise<void>;
}

export class InventoryService<
  TTransaction = unknown,
> implements InventoryPort<TTransaction> {
  constructor(private readonly repository: InventoryRepository<TTransaction>) {}

  async reserve(
    orderId: string,
    items: InventoryItem[],
    transaction?: TTransaction,
  ): Promise<void> {
    if (!orderId || items.length === 0) {
      throw new Error('An order ID and at least one stock item are required');
    }

    const variants = new Set<string>();
    for (const item of items) {
      if (
        !item.variantId ||
        !Number.isInteger(item.qty) ||
        item.qty <= 0 ||
        variants.has(item.variantId)
      ) {
        throw new Error(
          'Inventory items must have unique variants and positive integer quantities',
        );
      }
      variants.add(item.variantId);
    }

    await this.repository.reserve(orderId, items, transaction);
  }

  async release(orderId: string, transaction?: TTransaction): Promise<void> {
    if (!orderId) {
      throw new Error('An order ID is required');
    }
    await this.repository.release(orderId, transaction);
  }
}
