// Public API for Inventory: export ports and event contracts here.

export type InventoryItem = Readonly<{
  variantId: string;
  qty: number;
}>;

/**
 * Type-only contract for the future implementation of the error thrown by
 * InventoryPort.reserve when stock is insufficient.
 */
export interface InsufficientStockError extends Error {
  readonly code: 'INSUFFICIENT_STOCK';
  readonly variantId: string;
  readonly requested: number;
  readonly available: number;
}

export interface InventoryPort {
  reserve(orderId: string, items: InventoryItem[]): Promise<void>;
  release(orderId: string): Promise<void>;
}
