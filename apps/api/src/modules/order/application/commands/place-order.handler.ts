import { randomUUID } from 'node:crypto';
import type { DomainEvent } from '../../../../shared/events/domain-event';
import type { InventoryPort } from '../../../inventory';
import type { PricingPort } from '../../../pricing';
import type { OrderRepository } from '../ports/order.repository';
import type { OrderEventOutbox } from '../ports/order-event-outbox';
import type { OrderUnitOfWork } from '../ports/order-unit-of-work';
import type { PlaceOrderCommand } from './place-order.command';
import { OrderBuilder } from '../../domain/order-builder';
import type { OrderAggregate } from '../../domain/order.aggregate';
import {
  InvalidPlaceOrderError,
  InvalidPricingQuoteError,
} from '../order.errors';

export class PlaceOrderHandler<TTransaction> {
  constructor(
    private readonly pricing: PricingPort,
    private readonly inventory: InventoryPort<TTransaction>,
    private readonly orders: OrderRepository<TTransaction>,
    private readonly unitOfWork: OrderUnitOfWork<TTransaction>,
    private readonly outbox: OrderEventOutbox<TTransaction>,
    private readonly createId: () => string = randomUUID,
  ) {}

  async execute(command: PlaceOrderCommand): Promise<OrderAggregate> {
    if (
      !command.customerId ||
      command.items.length === 0 ||
      !command.shippingAddress.recipient ||
      !command.shippingAddress.line1 ||
      !command.shippingAddress.city ||
      !command.shippingAddress.country
    ) {
      throw new InvalidPlaceOrderError(
        'Customer, items, and a complete shipping address are required',
      );
    }
    const variantIds = new Set<string>();
    for (const item of command.items) {
      if (
        !item.variantId ||
        !Number.isInteger(item.quantity) ||
        item.quantity <= 0 ||
        variantIds.has(item.variantId)
      ) {
        throw new InvalidPlaceOrderError(
          'Order items must have unique variants and positive integer quantities',
        );
      }
      variantIds.add(item.variantId);
    }

    const quote = await this.pricing.calculate({
      userId: command.customerId,
      items: command.items.map((item) => ({
        variantId: item.variantId,
        qty: item.quantity,
      })),
      ...(command.voucherCode ? { voucherCode: command.voucherCode } : {}),
    });
    if (
      quote.lines.length !== command.items.length ||
      !Number.isFinite(quote.subtotal) ||
      quote.subtotal < 0 ||
      !Number.isFinite(quote.discount) ||
      quote.discount < 0 ||
      !Number.isFinite(quote.total) ||
      quote.total < 0 ||
      !quote.currency
    ) {
      throw new InvalidPricingQuoteError('Pricing returned an invalid quote');
    }

    const pricedByVariant = new Map(
      quote.lines.map((line) => [line.variantId, line]),
    );
    const orderLines = command.items.map((item) => {
      const priced = pricedByVariant.get(item.variantId);
      if (
        !priced ||
        priced.qty !== item.quantity ||
        !Number.isFinite(priced.unitPrice) ||
        priced.unitPrice < 0 ||
        !Number.isFinite(priced.lineTotal) ||
        priced.lineTotal < 0
      ) {
        throw new InvalidPricingQuoteError(
          `Pricing quote does not match variant ${item.variantId}`,
        );
      }
      return {
        variantId: item.variantId,
        quantity: item.quantity,
        unitPrice: priced.unitPrice,
        lineTotal: priced.lineTotal,
      };
    });

    const order = new OrderBuilder(this.createId())
      .forCustomer(command.customerId)
      .withItems(orderLines)
      .shippingTo(command.shippingAddress)
      .paidBy(command.paymentMethod)
      .withPrice(quote.subtotal, quote.discount, quote.total, quote.currency)
      .build();
    const event = this.orderCreatedEvent(order, command.correlationId);

    await this.unitOfWork.execute(async (transaction) => {
      await this.inventory.reserve(
        order.id,
        order.snapshot.items.map((item) => ({
          variantId: item.variantId,
          qty: item.quantity,
        })),
        transaction,
      );
      await this.orders.save(order, transaction);
      await this.outbox.append(event, transaction);
    });
    return order;
  }

  private orderCreatedEvent(
    order: OrderAggregate,
    correlationId = this.createId(),
  ): DomainEvent<'OrderCreated'> {
    return {
      eventId: this.createId(),
      occurredAt: order.snapshot.createdAt,
      correlationId,
      version: 1,
      eventType: 'OrderCreated',
      payload: {
        orderId: order.id,
        customerId: order.snapshot.customerId,
        status: order.status,
        paymentMethod: order.snapshot.paymentMethod,
        total: order.snapshot.total,
        currency: order.snapshot.currency,
        items: order.snapshot.items,
      },
    };
  }
}
