import type { Knex } from 'knex';
import { OutboxWriter } from '../../../shared/messaging/outbox/outbox-writer';
import type { IdentityEventOutbox } from '../application/ports/identity-event-outbox';

export class KnexIdentityEventOutbox implements IdentityEventOutbox<Knex.Transaction> {
  constructor(private readonly writer = new OutboxWriter()) {}

  append(
    event: Parameters<OutboxWriter['append']>[2],
    transaction: Knex.Transaction,
  ): Promise<void> {
    return this.writer.append(transaction, 'identity', event);
  }
}
