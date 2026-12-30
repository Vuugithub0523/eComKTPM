import { CartService, type CartStore } from './cart.service';

class MemoryCartStore implements CartStore {
  private readonly carts = new Map<string, Record<string, string>>();
  async read(userId: string) {
    return { ...(this.carts.get(userId) ?? {}) };
  }
  async write(userId: string, variantId: string, qty: number) {
    this.carts.set(userId, {
      ...(this.carts.get(userId) ?? {}),
      [variantId]: String(qty),
    });
  }
  async remove(userId: string, variantId: string) {
    const cart = { ...(this.carts.get(userId) ?? {}) };
    delete cart[variantId];
    this.carts.set(userId, cart);
  }
  async clear(userId: string) {
    this.carts.delete(userId);
  }
}

describe('CartService', () => {
  it('replaces quantity, removes items and isolates carts by user', async () => {
    const cart = new CartService(new MemoryCartStore());
    await cart.put('u1', { variantId: 'v1', qty: 2 });
    await cart.put('u1', { variantId: 'v1', qty: 3 });
    await cart.put('u2', { variantId: 'v1', qty: 1 });
    expect((await cart.get('u1')).items).toEqual([{ variantId: 'v1', qty: 3 }]);
    expect((await cart.get('u2')).items).toEqual([{ variantId: 'v1', qty: 1 }]);
    await cart.remove('u1', 'v1');
    expect((await cart.get('u1')).items).toEqual([]);
  });

  it('rejects invalid quantities', async () => {
    const cart = new CartService(new MemoryCartStore());
    await expect(cart.put('u1', { variantId: 'v1', qty: 0 })).rejects.toThrow(
      'positive integer',
    );
  });
});
