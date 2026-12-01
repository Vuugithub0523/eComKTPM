import {
  OrderAggregate,
  type OrderLine,
  type OrderSnapshot,
  type ShippingAddress,
} from './order.aggregate';

type PaymentMethod = OrderSnapshot['paymentMethod'];

export class OrderBuilder {
  private customerId?: string;
  private items?: ReadonlyArray<OrderLine>;
  private shippingAddress?: ShippingAddress;
  private paymentMethod?: PaymentMethod;
  private subtotal?: number;
  private discount?: number;
  private total?: number;
  private currency?: string;

  constructor(private readonly orderId: string) {}

  forCustomer(customerId: string): this {
    this.customerId = customerId;
    return this;
  }

  withItems(items: ReadonlyArray<OrderLine>): this {
    this.items = items;
    return this;
  }

  shippingTo(address: ShippingAddress): this {
    this.shippingAddress = address;
    return this;
  }

  paidBy(paymentMethod: PaymentMethod): this {
    this.paymentMethod = paymentMethod;
    return this;
  }

  withPrice(
    subtotal: number,
    discount: number,
    total: number,
    currency: string,
  ): this {
    this.subtotal = subtotal;
    this.discount = discount;
    this.total = total;
    this.currency = currency;
    return this;
  }

  build(createdAt = new Date().toISOString()): OrderAggregate {
    if (
      !this.customerId ||
      !this.items ||
      !this.shippingAddress ||
      !this.paymentMethod ||
      this.subtotal === undefined ||
      this.discount === undefined ||
      this.total === undefined ||
      !this.currency
    ) {
      throw new Error('Order is incomplete');
    }
    if (
      this.items.length === 0 ||
      this.items.some(
        (item) =>
          !item.variantId ||
          !Number.isInteger(item.quantity) ||
          item.quantity <= 0 ||
          !Number.isFinite(item.unitPrice) ||
          item.unitPrice < 0 ||
          !Number.isFinite(item.lineTotal) ||
          item.lineTotal < 0,
      )
    ) {
      throw new Error('Order items are invalid');
    }

    if (
      !Number.isFinite(this.subtotal) ||
      !Number.isFinite(this.discount) ||
      !Number.isFinite(this.total) ||
      this.subtotal < 0 ||
      this.discount < 0 ||
      this.total < 0
    ) {
      throw new Error('Order price breakdown is invalid');
    }

    const snapshot: OrderSnapshot = Object.freeze({
      customerId: this.customerId,
      items: Object.freeze(
        this.items.map((item) => Object.freeze({ ...item })),
      ),
      shippingAddress: Object.freeze({ ...this.shippingAddress }),
      paymentMethod: this.paymentMethod,
      subtotal: this.subtotal,
      discount: this.discount,
      total: this.total,
      currency: this.currency,
      createdAt,
    });
    return OrderAggregate.create(this.orderId, snapshot);
  }
}
