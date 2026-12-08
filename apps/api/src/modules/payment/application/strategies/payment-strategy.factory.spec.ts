import { CodStrategy } from './cod.strategy';
import { PaymentStrategyFactory } from './payment-strategy.factory';
import { InvalidPaymentRequestError } from '../../domain/payment.errors';

describe('PaymentStrategyFactory', () => {
  it('selects a strategy from the public payment method', () => {
    const factory = new PaymentStrategyFactory([new CodStrategy()]);
    expect(factory.create('COD')).toBeInstanceOf(CodStrategy);
  });

  it('fails clearly when the selected strategy is not registered', () => {
    const factory = new PaymentStrategyFactory([new CodStrategy()]);
    expect(() => factory.create('VNPAY')).toThrow(InvalidPaymentRequestError);
  });
});
