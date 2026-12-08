// Public API for Inventory: export ports and event contracts here.

export type InventoryItem = Readonly<{
  variantId: string;
  qty: number;
}>;

export interface InventoryPort<TTransaction = unknown> {
  reserve(
    orderId: string,
    items: InventoryItem[],
    transaction?: TTransaction,
  ): Promise<void>;
  release(orderId: string, transaction?: TTransaction): Promise<void>;
}

export { InsufficientStockError } from './domain/insufficient-stock.error';
export { InventoryModule } from './inventory.module';
export { INVENTORY_PORT } from './inventory.tokens';
