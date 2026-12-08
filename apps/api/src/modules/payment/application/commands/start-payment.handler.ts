import { randomUUID } from 'node:crypto';
import type { DomainEvent } from '../../../../shared/events/domain-event';
import type { PaymentMethod } from '../../index';
import { PaymentAggregate } from '../../domain/payment.aggregate';
import { InvalidPaymentRequestError } from '../../domain/payment.errors';
import type { PaymentEventOutbox } from '../ports/payment-event-outbox';
import type { PaymentRepository } from '../ports/payment.repository';
import type { PaymentUnitOfWork } from '../ports/payment-unit-of-work';
import type { PaymentStrategyFactory } from '../strategies/payment-strategy.factory';

export type StartPaymentCommand = Readonly<{
  orderId: string;
  userId: string;
  method: PaymentMethod;
  amount: number;
  currency: string;
  returnUrl?: string;
  correlationId: string;
}>;

// Application use case: persist the payment intent before selecting a gateway strategy.
export class StartPaymentHandler<TTransaction> {
  constructor(
    private readonly strategies: PaymentStrategyFactory,
    private readonly payments: PaymentRepository<TTransaction>,
    private readonly unitOfWork: PaymentUnitOfWork<TTransaction>,
    private readonly outbox: PaymentEventOutbox<TTransaction>,
    private readonly createId: () => string = randomUUID,
  ) {}

  async execute(command: StartPaymentCommand) {
    if (
      !command.correlationId ||
      !Number.isFinite(command.amount) ||
      command.amount < 0
    ) {
      throw new InvalidPaymentRequestError(
        'Correlation ID and a non-negative amount are required',
      );
    }
    const paymentId = this.createId();
    const now = new Date().toISOString();
    const payment = PaymentAggregate.create({
      id: paymentId,
      orderId: command.orderId,
      userId: command.userId,
      method: command.method,
      amount: command.amount,
      currency: command.currency,
      createdAt: now,
      updatedAt: now,
    });

    await this.unitOfWork.execute((transaction) =>
      this.payments.save(payment, transaction),
    );
    const strategy = this.strategies.create(command.method);
    try {
      return {
        paymentId,
        ...(await strategy.initiate({
          paymentId,
          orderId: command.orderId,
          amount: command.amount,
          currency: command.currency,
          ...(command.returnUrl ? { returnUrl: command.returnUrl } : {}),
        })),
      };
    } catch (error) {
      payment.markFailed('GATEWAY_UNAVAILABLE');
      await this.unitOfWork.execute(async (transaction) => {
        await this.payments.save(payment, transaction);
        await this.outbox.append(
          this.failedEvent(payment.snapshot, command.correlationId),
          transaction,
        );
      });
      throw error;
    }
  }

  private failedEvent(
    payment: PaymentAggregate['snapshot'],
    correlationId: string,
  ): DomainEvent {
    const event: DomainEvent<'PaymentFailed'> = {
      eventId: this.createId(),
      occurredAt: new Date().toISOString(),
      correlationId,
      version: 1,
      eventType: 'PaymentFailed',
      payload: {
        orderId: payment.orderId,
        userId: payment.userId,
        reasonCode: payment.failureCode ?? 'GATEWAY_UNAVAILABLE',
      },
    };
    return event;
  }
}
