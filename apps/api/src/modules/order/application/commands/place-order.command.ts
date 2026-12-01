import type { ShippingAddress } from '../../domain/order.aggregate';

export type PlaceOrderCommand = Readonly<{
  customerId: string;
  items: ReadonlyArray<Readonly<{ variantId: string; quantity: number }>>;
  shippingAddress: ShippingAddress;
  paymentMethod: 'COD' | 'VNPAY' | 'MOMO';
  voucherCode?: string;
  correlationId?: string;
}>;
