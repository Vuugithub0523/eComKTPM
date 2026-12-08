import type { DomainEvent } from '../../../../shared/events/domain-event';

export interface PaymentEventOutbox<TTransaction> {
  append(event: DomainEvent, transaction: TTransaction): Promise<void>;
}
