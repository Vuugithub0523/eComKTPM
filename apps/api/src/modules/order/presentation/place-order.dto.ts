import type { PlaceOrderCommand } from '../application/commands/place-order.command';

export type PlaceOrderDto = Omit<
  PlaceOrderCommand,
  'customerId' | 'correlationId'
>;
