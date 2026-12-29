import { CartVariantNotFoundError } from './cart.errors';
import type { CartRepository } from './cart.ports';
import { CartService } from './cart.service';
import type { CartOwner, CartSnapshot } from '../domain/cart';

class InMemoryCartRepository implements CartRepository {
  private readonly carts = new Map<string, Map<string, number>>();

  async get(owner: CartOwner): Promise<CartSnapshot> {
    return {
      owner,
      items: [...(this.carts.get(this.key(owner)) ?? new Map()).entries()].map(
        ([variantId, quantity]) => ({ variantId, quantity }),
      ),
      updatedAt: null,
    };
  }

  async add(
    owner: CartOwner,
    variantId: string,
    quantity: number,
  ): Promise<CartSnapshot> {
    const cart = this.getOrCreate(owner);
    cart.set(variantId, (cart.get(variantId) ?? 0) + quantity);
    return this.get(owner);
  }

  async setQuantity(
    owner: CartOwner,
    variantId: string,
    quantity: number,
  ): Promise<CartSnapshot> {
    this.getOrCreate(owner).set(variantId, quantity);
    return this.get(owner);
  }

  async remove(owner: CartOwner, variantId: string): Promise<CartSnapshot> {
    this.getOrCreate(owner).delete(variantId);
    return this.get(owner);
  }

  async clear(owner: CartOwner): Promise<void> {
    this.carts.delete(this.key(owner));
  }

  async mergeGuestIntoUser(
    userId: string,
    guestId: string,
  ): Promise<CartSnapshot> {
    const user: CartOwner = { type: 'user', id: userId };
    const guest: CartOwner = { type: 'guest', id: guestId };
    const userCart = this.getOrCreate(user);
    for (const [variantId, quantity] of this.getOrCreate(guest)) {
      userCart.set(variantId, (userCart.get(variantId) ?? 0) + quantity);
    }
    this.carts.delete(this.key(guest));
    return this.get(user);
  }

  private getOrCreate(owner: CartOwner): Map<string, number> {
    const key = this.key(owner);
    const current = this.carts.get(key);
    if (current) {
      return current;
    }
    const created = new Map<string, number>();
    this.carts.set(key, created);
    return created;
  }

  private key(owner: CartOwner): string {
    return `${owner.type}:${owner.id}`;
  }
}

describe('CartService', () => {
  const guestId = 'c0ffee00-0000-4000-8000-000000000001';
  const userId = 'c0ffee00-0000-4000-8000-000000000002';
  const variantId = 'c0ffee00-0000-4000-8000-000000000003';
  let service: CartService;
  let repository: InMemoryCartRepository;

  beforeEach(() => {
    repository = new InMemoryCartRepository();
    service = new CartService(repository, {
      getVariants: async (ids) =>
        ids.includes(variantId)
          ? [
              {
                variantId,
                productId: 'product-1',
                sku: 'SKU',
                name: 'Item',
                price: 10,
              },
            ]
          : [],
    });
  });

  it('adds, updates, removes and clears cart items', async () => {
    const owner: CartOwner = { type: 'user', id: userId };
    await service.add(owner, variantId, 2);
    expect((await service.get(owner)).items).toEqual([
      { variantId, quantity: 2 },
    ]);

    await service.setQuantity(owner, variantId, 4);
    expect((await service.get(owner)).items).toEqual([
      { variantId, quantity: 4 },
    ]);

    await service.remove(owner, variantId);
    expect((await service.get(owner)).items).toEqual([]);

    await service.add(owner, variantId, 1);
    await service.clear(owner);
    expect((await service.get(owner)).items).toEqual([]);
  });

  it('merges guest quantities into the signed-in user cart', async () => {
    await service.add({ type: 'guest', id: guestId }, variantId, 2);
    await service.add({ type: 'user', id: userId }, variantId, 3);

    const merged = await service.mergeGuestIntoUser(userId, guestId);

    expect(merged.items).toEqual([{ variantId, quantity: 5 }]);
    expect((await service.get({ type: 'guest', id: guestId })).items).toEqual(
      [],
    );
  });

  it('rejects unknown variants and invalid quantities', async () => {
    await expect(
      service.add({ type: 'user', id: userId }, 'missing-variant', 1),
    ).rejects.toBeInstanceOf(CartVariantNotFoundError);
    await expect(
      service.add({ type: 'user', id: userId }, variantId, 0),
    ).rejects.toThrow('positive safe integer');
  });
});
