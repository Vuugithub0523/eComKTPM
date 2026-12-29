import type { CartOwner, CartSnapshot } from '../domain/cart';
import type { VariantView } from '../../catalog';

export interface CartRepository {
  get(owner: CartOwner): Promise<CartSnapshot>;
  add(
    owner: CartOwner,
    variantId: string,
    quantity: number,
  ): Promise<CartSnapshot>;
  setQuantity(
    owner: CartOwner,
    variantId: string,
    quantity: number,
  ): Promise<CartSnapshot>;
  remove(owner: CartOwner, variantId: string): Promise<CartSnapshot>;
  clear(owner: CartOwner): Promise<void>;
  mergeGuestIntoUser(userId: string, guestId: string): Promise<CartSnapshot>;
}

export interface CartPort {
  get(owner: CartOwner): Promise<CartSnapshot>;
  add(
    owner: CartOwner,
    variantId: string,
    quantity: number,
  ): Promise<CartSnapshot>;
  setQuantity(
    owner: CartOwner,
    variantId: string,
    quantity: number,
  ): Promise<CartSnapshot>;
  remove(owner: CartOwner, variantId: string): Promise<CartSnapshot>;
  clear(owner: CartOwner): Promise<void>;
  mergeGuestIntoUser(userId: string, guestId: string): Promise<CartSnapshot>;
}

export interface CartCatalogPort {
  getVariants(ids: string[]): Promise<VariantView[]>;
}
