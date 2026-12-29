export type CartOwner = Readonly<{
  type: 'user' | 'guest';
  id: string;
}>;

export type CartItem = Readonly<{
  variantId: string;
  quantity: number;
}>;

export type CartSnapshot = Readonly<{
  owner: CartOwner;
  items: readonly CartItem[];
  updatedAt: string | null;
}>;

export class InvalidCartInputError extends Error {}

export function assertValidQuantity(quantity: number): void {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    throw new InvalidCartInputError(
      'Cart quantity must be a positive safe integer',
    );
  }
}

export function assertValidOwner(owner: CartOwner): void {
  if (!owner.id || (owner.type !== 'user' && owner.type !== 'guest')) {
    throw new InvalidCartInputError('A cart owner is required');
  }
}
