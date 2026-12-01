import { InvalidOrderTransitionError, type OrderStatus } from './order-state';
import { OrderAggregate } from './order.aggregate';
import { OrderBuilder } from './order-builder';

function createOrder(): OrderAggregate {
  return new OrderBuilder('order-1')
    .forCustomer('customer-1')
    .withItems([
      {
        variantId: 'variant-1',
        quantity: 2,
        unitPrice: 1250,
        lineTotal: 2500,
      },
    ])
    .shippingTo({
      recipient: 'Customer',
      line1: '1 Main Street',
      city: 'Hanoi',
      country: 'VN',
    })
    .paidBy('COD')
    .withPrice(2500, 0, 2500, 'VND')
    .build('2026-12-01T00:00:00.000Z');
}

function createOrderInState(status: OrderStatus): OrderAggregate {
  const transitions: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
    PENDING: [],
    CONFIRMED: ['CONFIRMED'],
    SHIPPING: ['CONFIRMED', 'SHIPPING'],
    DELIVERED: ['CONFIRMED', 'SHIPPING', 'DELIVERED'],
    CANCELLED: ['CANCELLED'],
    REFUNDED: ['CONFIRMED', 'SHIPPING', 'DELIVERED', 'REFUNDED'],
  };
  return transitions[status].reduce(
    (order, nextStatus) => order.transitionTo(nextStatus),
    createOrder(),
  );
}

describe('OrderAggregate state transitions', () => {
  it('allows the documented order lifecycle', () => {
    const delivered = createOrder()
      .transitionTo('CONFIRMED')
      .transitionTo('SHIPPING')
      .transitionTo('DELIVERED');

    expect(delivered.status).toBe('DELIVERED');
    expect(delivered.transitionTo('REFUNDED').status).toBe('REFUNDED');
  });

  it.each([
    ['PENDING', 'SHIPPING'],
    ['DELIVERED', 'CANCELLED'],
    ['CANCELLED', 'CONFIRMED'],
    ['REFUNDED', 'REFUNDED'],
  ] as const)('rejects transition from %s to %s', (initial, requested) => {
    const order = createOrderInState(initial);
    expect(() => order.transitionTo(requested)).toThrow(
      InvalidOrderTransitionError,
    );
  });
});
