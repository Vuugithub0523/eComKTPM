import type { CartItem, CartPort, CartSnapshot } from '../index';

export interface CartStore {
  read(userId: string): Promise<Record<string, string>>;
  write(userId: string, variantId: string, qty: number): Promise<void>;
  remove(userId: string, variantId: string): Promise<void>;
  clear(userId: string): Promise<void>;
}

export class CartService implements CartPort {
  constructor(private readonly store: CartStore) {}

  async get(userId: string): Promise<CartSnapshot> {
    const items = await this.store.read(userId);
    return {
      userId,
      items: Object.entries(items)
        .map(([variantId, rawQty]) => ({ variantId, qty: Number(rawQty) }))
        .filter((item) => Number.isSafeInteger(item.qty) && item.qty > 0)
        .sort((a, b) => a.variantId.localeCompare(b.variantId)),
    };
  }

  async put(userId: string, item: CartItem): Promise<CartSnapshot> {
    if (
      !userId ||
      !item.variantId.trim() ||
      !Number.isSafeInteger(item.qty) ||
      item.qty <= 0
    ) {
      throw new Error(
        'Cart item requires a variant ID and positive integer quantity',
      );
    }
    await this.store.write(userId, item.variantId, item.qty);
    return this.get(userId);
  }

  async remove(userId: string, variantId: string): Promise<CartSnapshot> {
    if (!userId || !variantId.trim())
      throw new Error('User and variant IDs are required');
    await this.store.remove(userId, variantId);
    return this.get(userId);
  }

  clear(userId: string): Promise<void> {
    if (!userId) throw new Error('User ID is required');
    return this.store.clear(userId);
  }
}
