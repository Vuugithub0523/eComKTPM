// Public API for Cart: export ports and event contracts here.
export type CartItem = Readonly<{ variantId: string; qty: number }>;
export type CartSnapshot = Readonly<{
  userId: string;
  items: readonly CartItem[];
}>;

export interface CartPort {
  get(userId: string): Promise<CartSnapshot>;
  put(userId: string, item: CartItem): Promise<CartSnapshot>;
  remove(userId: string, variantId: string): Promise<CartSnapshot>;
  clear(userId: string): Promise<void>;
}

export { CART_PORT } from './cart.tokens';

// Exposed for application composition; consumers should depend on CART_PORT.
export { CartModule } from './cart.module';
