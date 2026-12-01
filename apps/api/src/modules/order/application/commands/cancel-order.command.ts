export type OrderCancellationReason =
  'CUSTOMER_REQUEST' | 'PAYMENT_FAILED' | 'PAYMENT_TIMEOUT';

export type CancelOrderCommand = Readonly<{
  orderId: string;
  customerId: string;
  correlationId?: string;
  reason?: OrderCancellationReason;
}>;
