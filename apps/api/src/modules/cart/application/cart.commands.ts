import type { CartOwner, CartSnapshot } from '../domain/cart';

export class AddCartItemCommand {
  constructor(
    readonly owner: CartOwner,
    readonly variantId: string,
    readonly quantity: number,
  ) {}
}

export class SetCartItemQuantityCommand {
  constructor(
    readonly owner: CartOwner,
    readonly variantId: string,
    readonly quantity: number,
  ) {}
}

export class RemoveCartItemCommand {
  constructor(
    readonly owner: CartOwner,
    readonly variantId: string,
  ) {}
}

export class ClearCartCommand {
  constructor(readonly owner: CartOwner) {}
}

export class MergeGuestCartCommand {
  constructor(
    readonly userId: string,
    readonly guestId: string,
  ) {}
}

export class GetCartQuery {
  constructor(readonly owner: CartOwner) {}
}

export type CartResult = CartSnapshot;
