import type { DomainEvent } from '../../../../shared/events/domain-event';

export interface OrderEventOutbox<TTransaction> {
  append(event: DomainEvent, transaction: TTransaction): Promise<void>;
}
