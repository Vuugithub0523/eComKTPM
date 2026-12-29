import { Inject, Injectable } from '@nestjs/common';
import type { CartOwner, CartSnapshot } from '../domain/cart';
import { assertValidOwner, assertValidQuantity } from '../domain/cart';
import { CartVariantNotFoundError } from './cart.errors';
import type { CartCatalogPort, CartPort, CartRepository } from './cart.ports';
import { CART_CATALOG, CART_REPOSITORY } from './cart.tokens';

@Injectable()
export class CartService implements CartPort {
  constructor(
    @Inject(CART_REPOSITORY) private readonly carts: CartRepository,
    @Inject(CART_CATALOG) private readonly catalog: CartCatalogPort,
  ) {}

  get(owner: CartOwner): Promise<CartSnapshot> {
    assertValidOwner(owner);
    return this.carts.get(owner);
  }

  async add(
    owner: CartOwner,
    variantId: string,
    quantity: number,
  ): Promise<CartSnapshot> {
    assertValidOwner(owner);
    assertValidQuantity(quantity);
    await this.assertVariant(variantId);
    return this.carts.add(owner, variantId, quantity);
  }

  async setQuantity(
    owner: CartOwner,
    variantId: string,
    quantity: number,
  ): Promise<CartSnapshot> {
    assertValidOwner(owner);
    assertValidQuantity(quantity);
    await this.assertVariant(variantId);
    return this.carts.setQuantity(owner, variantId, quantity);
  }

  async remove(owner: CartOwner, variantId: string): Promise<CartSnapshot> {
    assertValidOwner(owner);
    return this.carts.remove(owner, variantId);
  }

  async clear(owner: CartOwner): Promise<void> {
    assertValidOwner(owner);
    await this.carts.clear(owner);
  }

  async mergeGuestIntoUser(
    userId: string,
    guestId: string,
  ): Promise<CartSnapshot> {
    const owner: CartOwner = { type: 'user', id: userId };
    assertValidOwner(owner);
    const guest = await this.carts.get({ type: 'guest', id: guestId });
    for (const item of guest.items) {
      await this.assertVariant(item.variantId);
    }
    return this.carts.mergeGuestIntoUser(userId, guestId);
  }

  private async assertVariant(variantId: string): Promise<void> {
    const variants = await this.catalog.getVariants([variantId]);
    if (!variants.some((variant) => variant.variantId === variantId)) {
      throw new CartVariantNotFoundError(
        `Variant ${variantId} is not available in Catalog`,
      );
    }
  }
}
