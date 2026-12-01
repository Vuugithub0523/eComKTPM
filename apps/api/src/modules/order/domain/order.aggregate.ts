import { createOrderState, type OrderStatus } from './order-state';

export type OrderLine = Readonly<{
  variantId: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}>;

export type ShippingAddress = Readonly<{
  recipient: string;
  line1: string;
  city: string;
  postalCode?: string;
  country: string;
}>;

export type OrderSnapshot = Readonly<{
  customerId: string;
  items: ReadonlyArray<OrderLine>;
  shippingAddress: ShippingAddress;
  paymentMethod: 'COD' | 'VNPAY' | 'MOMO';
  subtotal: number;
  discount: number;
  total: number;
  currency: string;
  createdAt: string;
}>;

export class OrderAggregate {
  private constructor(
    readonly id: string,
    readonly snapshot: OrderSnapshot,
    readonly status: OrderStatus,
  ) {}

  static create(id: string, snapshot: OrderSnapshot): OrderAggregate {
    if (!id || !snapshot.customerId || snapshot.items.length === 0) {
      throw new Error(
        'An order requires an ID, customer, and at least one item',
      );
    }
    if (
      !Number.isFinite(snapshot.total) ||
      snapshot.total < 0 ||
      !Number.isFinite(snapshot.subtotal) ||
      snapshot.subtotal < 0 ||
      !Number.isFinite(snapshot.discount) ||
      snapshot.discount < 0 ||
      !snapshot.currency
    ) {
      throw new Error('Order total and currency are invalid');
    }
    return new OrderAggregate(id, snapshot, 'PENDING');
  }

  static rehydrate(
    id: string,
    snapshot: OrderSnapshot,
    status: OrderStatus,
  ): OrderAggregate {
    createOrderState(status);
    return new OrderAggregate(id, snapshot, status);
  }

  transitionTo(status: OrderStatus): OrderAggregate {
    const nextState = createOrderState(this.status).transitionTo(status);
    return new OrderAggregate(this.id, this.snapshot, nextState.status);
  }
}
