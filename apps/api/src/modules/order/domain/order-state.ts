export type OrderStatus =
  'PENDING' | 'CONFIRMED' | 'SHIPPING' | 'DELIVERED' | 'CANCELLED' | 'REFUNDED';

export class InvalidOrderTransitionError extends Error {
  readonly code = 'INVALID_ORDER_TRANSITION';

  constructor(
    readonly current: OrderStatus,
    readonly requested: OrderStatus,
  ) {
    super(`Cannot transition order from ${current} to ${requested}`);
    this.name = 'InvalidOrderTransitionError';
  }
}

export interface OrderState {
  readonly status: OrderStatus;
  transitionTo(status: OrderStatus): OrderState;
}

abstract class BaseOrderState implements OrderState {
  abstract readonly status: OrderStatus;
  protected abstract readonly allowedTransitions: readonly OrderStatus[];

  transitionTo(status: OrderStatus): OrderState {
    if (!this.allowedTransitions.includes(status)) {
      throw new InvalidOrderTransitionError(this.status, status);
    }
    return createOrderState(status);
  }
}

class PendingState extends BaseOrderState {
  readonly status = 'PENDING';
  protected readonly allowedTransitions = ['CONFIRMED', 'CANCELLED'] as const;
}

class ConfirmedState extends BaseOrderState {
  readonly status = 'CONFIRMED';
  protected readonly allowedTransitions = ['SHIPPING', 'CANCELLED'] as const;
}

class ShippingState extends BaseOrderState {
  readonly status = 'SHIPPING';
  protected readonly allowedTransitions = ['DELIVERED'] as const;
}

class DeliveredState extends BaseOrderState {
  readonly status = 'DELIVERED';
  protected readonly allowedTransitions = ['REFUNDED'] as const;
}

class CancelledState extends BaseOrderState {
  readonly status = 'CANCELLED';
  protected readonly allowedTransitions = [] as const;
}

class RefundedState extends BaseOrderState {
  readonly status = 'REFUNDED';
  protected readonly allowedTransitions = [] as const;
}

export function createOrderState(status: OrderStatus): OrderState {
  switch (status) {
    case 'PENDING':
      return new PendingState();
    case 'CONFIRMED':
      return new ConfirmedState();
    case 'SHIPPING':
      return new ShippingState();
    case 'DELIVERED':
      return new DeliveredState();
    case 'CANCELLED':
      return new CancelledState();
    case 'REFUNDED':
      return new RefundedState();
  }
}
