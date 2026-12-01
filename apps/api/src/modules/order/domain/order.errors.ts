export class OrderNotFoundError extends Error {
  readonly code = 'ORDER_NOT_FOUND';

  constructor(readonly orderId: string) {
    super(`Order ${orderId} was not found`);
    this.name = 'OrderNotFoundError';
  }
}

export class OrderOwnershipError extends Error {
  readonly code = 'ORDER_ACCESS_DENIED';

  constructor(readonly orderId: string) {
    super(`Customer is not allowed to cancel order ${orderId}`);
    this.name = 'OrderOwnershipError';
  }
}
