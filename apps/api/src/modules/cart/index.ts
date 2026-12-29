// Public API for Cart: export ports and event contracts here.

export { CART_PORT } from './application/cart.tokens';
export type { CartPort } from './application/cart.ports';
export { CartModule } from './cart.module';
export type { CartItem, CartOwner, CartSnapshot } from './domain/cart';
