import {
  Inject,
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { Knex } from 'knex';
import { KNEX } from '../../database/database.module';
import { CorrelationContext } from '../../logger/correlation-context';
import { StructuredLogger } from '../../logger/structured-logger';
import { MODULE_SCHEMAS } from '../../migrations/module-schemas';
import { KnexOutboxStore } from './knex-outbox-store';
import { OutboxRelay } from './outbox-relay';
import { RABBIT_EVENT_PUBLISHER } from './rabbit-messaging.module';
import type { EventPublisher } from './outbox.types';

@Injectable()
export class OutboxRelayWorker implements OnModuleInit, OnModuleDestroy {
  private interval: NodeJS.Timeout | undefined;
  private polling = false;
  private readonly relay: OutboxRelay;

  constructor(
    @Inject(KNEX) knex: Knex,
    @Inject(RABBIT_EVENT_PUBLISHER) publisher: EventPublisher,
    correlation: CorrelationContext,
    private readonly logger: StructuredLogger,
  ) {
    this.relay = new OutboxRelay(
      new KnexOutboxStore(knex),
      publisher,
      correlation,
      logger,
    );
  }

  onModuleInit(): void {
    this.interval = setInterval(() => {
      void this.poll();
    }, 1_000);
    void this.poll();
  }

  onModuleDestroy(): void {
    if (this.interval) {
      clearInterval(this.interval);
    }
  }

  private async poll(): Promise<void> {
    if (this.polling) {
      return;
    }
    this.polling = true;
    try {
      for (const schema of MODULE_SCHEMAS) {
        await this.relay.publishPending(schema);
      }
    } catch (error) {
      this.logger.error('Outbox polling failed', error);
    } finally {
      this.polling = false;
    }
  }
}
