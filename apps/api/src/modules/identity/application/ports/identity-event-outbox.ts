import type { DomainEvent } from '../../../../shared/events/domain-event';

export interface IdentityEventOutbox<TTransaction> {
  append(event: DomainEvent, transaction: TTransaction): Promise<void>;
}
