import type { Knex } from 'knex';
import { OutboxWriter } from '../../../shared/messaging/outbox/outbox-writer';
import type { OrderEventOutbox } from '../application/ports/order-event-outbox';

export class KnexOrderEventOutbox implements OrderEventOutbox<Knex.Transaction> {
  constructor(private readonly writer = new OutboxWriter()) {}

  append(
    event: Parameters<OutboxWriter['append']>[2],
    transaction: Knex.Transaction,
  ): Promise<void> {
    return this.writer.append(transaction, 'order', event);
  }
}
