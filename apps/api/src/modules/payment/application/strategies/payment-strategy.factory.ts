import type { PaymentMethod } from '../../index';
import type { PaymentStrategy } from '../ports/payment-strategy';
import { InvalidPaymentRequestError } from '../../domain/payment.errors';

// Factory Method: method selection stays outside the checkout flow.
export class PaymentStrategyFactory {
  constructor(private readonly strategies: readonly PaymentStrategy[]) {}

  create(method: PaymentMethod): PaymentStrategy {
    const strategy = this.strategies.find(
      (candidate) => candidate.method === method,
    );
    if (!strategy)
      throw new InvalidPaymentRequestError(
        `Unsupported payment method: ${method}`,
      );
    return strategy;
  }
}
