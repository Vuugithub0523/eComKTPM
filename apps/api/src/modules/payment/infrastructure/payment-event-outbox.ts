import type { Knex } from 'knex';
import { OutboxWriter } from '../../../shared/messaging/outbox/outbox-writer';
import type { PaymentEventOutbox } from '../application/ports/payment-event-outbox';

export class KnexPaymentEventOutbox implements PaymentEventOutbox<Knex.Transaction> {
  constructor(private readonly writer = new OutboxWriter()) {}

  append(
    event: Parameters<OutboxWriter['append']>[2],
    transaction: Knex.Transaction,
  ): Promise<void> {
    return this.writer.append(transaction, 'payment', event);
  }
}
