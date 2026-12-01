import { CancelOrderHandler } from '../../src/modules/order/application/commands/cancel-order.handler';
import { PlaceOrderHandler } from '../../src/modules/order/application/commands/place-order.handler';
import { InMemoryInventoryPort } from '../../src/modules/inventory/testing/in-memory-inventory-port';
import { InMemoryPricingPort } from '../../src/modules/pricing/testing/in-memory-pricing-port';
import { InMemoryOrderStore } from '../../src/modules/order/testing/in-memory-order-store';

describe('Place COD order', () => {
  it('prices the order, reserves stock, and records OrderCreated', async () => {
    const inventory = new InMemoryInventoryPort({ 'variant-1': 5 });
    const pricing = new InMemoryPricingPort({ 'variant-1': 1250 });
    const store = new InMemoryOrderStore();
    let id = 0;
    const createId = () => `test-id-${++id}`;
    const placeOrder = new PlaceOrderHandler(
      pricing,
      inventory,
      store,
      store,
      store,
      createId,
    );

    const order = await placeOrder.execute({
      customerId: 'customer-1',
      items: [{ variantId: 'variant-1', quantity: 2 }],
      shippingAddress: {
        recipient: 'Customer',
        line1: '1 Main Street',
        city: 'Hanoi',
        country: 'VN',
      },
      paymentMethod: 'COD',
      correlationId: 'correlation-1',
    });

    expect(order.status).toBe('PENDING');
    expect(order.snapshot.total).toBe(2500);
    expect(order.snapshot.currency).toBe('VND');
    expect(inventory.available('variant-1')).toBe(3);
    expect(store.savedOrders).toEqual([order]);
    expect(store.writtenEvents).toHaveLength(1);
    expect(store.writtenEvents[0]).toMatchObject({
      eventType: 'OrderCreated',
      correlationId: 'correlation-1',
      payload: { orderId: order.id, status: 'PENDING', total: 2500 },
    });
  });

  it('does not save or emit an order when stock is insufficient', async () => {
    const inventory = new InMemoryInventoryPort({ 'variant-1': 1 });
    const pricing = new InMemoryPricingPort({ 'variant-1': 1250 });
    const store = new InMemoryOrderStore();
    const placeOrder = new PlaceOrderHandler(
      pricing,
      inventory,
      store,
      store,
      store,
      () => 'order-1',
    );

    await expect(
      placeOrder.execute({
        customerId: 'customer-1',
        items: [{ variantId: 'variant-1', quantity: 2 }],
        shippingAddress: {
          recipient: 'Customer',
          line1: '1 Main Street',
          city: 'Hanoi',
          country: 'VN',
        },
        paymentMethod: 'COD',
      }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });

    expect(inventory.available('variant-1')).toBe(1);
    expect(store.savedOrders).toHaveLength(0);
    expect(store.writtenEvents).toHaveLength(0);
  });

  it('cancels a pending order and releases its stock once', async () => {
    const inventory = new InMemoryInventoryPort({ 'variant-1': 5 });
    const pricing = new InMemoryPricingPort({ 'variant-1': 1250 });
    const store = new InMemoryOrderStore();
    const placeOrder = new PlaceOrderHandler(
      pricing,
      inventory,
      store,
      store,
      store,
      () => 'order-1',
    );
    const order = await placeOrder.execute({
      customerId: 'customer-1',
      items: [{ variantId: 'variant-1', quantity: 2 }],
      shippingAddress: {
        recipient: 'Customer',
        line1: '1 Main Street',
        city: 'Hanoi',
        country: 'VN',
      },
      paymentMethod: 'COD',
    });
    const cancelOrder = new CancelOrderHandler(
      inventory,
      store,
      store,
      store,
      () => 'cancel-event',
    );

    await expect(
      cancelOrder.execute({
        orderId: order.id,
        customerId: 'another-customer',
      }),
    ).rejects.toMatchObject({ code: 'ORDER_ACCESS_DENIED' });
    expect(inventory.available('variant-1')).toBe(3);

    await cancelOrder.execute({
      orderId: order.id,
      customerId: 'customer-1',
      correlationId: 'correlation-1',
    });
    await expect(
      cancelOrder.execute({
        orderId: order.id,
        customerId: 'customer-1',
        correlationId: 'correlation-2',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_ORDER_TRANSITION' });

    expect((await store.findById(order.id))?.status).toBe('CANCELLED');
    expect(inventory.available('variant-1')).toBe(5);
    expect(store.writtenEvents.map((event) => event.eventType)).toEqual([
      'OrderCreated',
      'OrderCancelled',
    ]);
  });
});
