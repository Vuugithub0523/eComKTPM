import {
  Inject,
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Knex } from 'knex';
import { KNEX } from '../../../shared/database/database.module';
import { CorrelationContext } from '../../../shared/logger/correlation-context';
import { StructuredLogger } from '../../../shared/logger/structured-logger';
import { RabbitEventConsumer } from '../../../shared/messaging/consumer/rabbit-event-consumer';
import type { DomainEvent } from '../../../shared/events/domain-event';
import type { EventRoute } from '../../../shared/messaging/consumer/rabbit-event-consumer';
import { SearchEventsHandler } from '../application/search-events.handler';

@Injectable()
export class SearchEventsConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly consumer: RabbitEventConsumer;

  constructor(
    config: ConfigService,
    @Inject(KNEX) knex: Knex,
    correlation: CorrelationContext,
    logger: StructuredLogger,
    handler: SearchEventsHandler,
  ) {
    const handle = (event: DomainEvent, transaction: Knex.Transaction) =>
      handler.handle(event, transaction);
    const routes: EventRoute[] = [
      {
        queue: 'search.product-events',
        eventTypes: ['ProductCreated', 'ProductUpdated', 'PriceChanged'],
        schema: 'search',
        handle,
      },
    ];
    if (config.get<string>('SEARCH_INVENTORY_EVENTS_ENABLED') === 'true') {
      routes.push({
        queue: 'search.inventory-events',
        eventTypes: ['InventoryUpdated'],
        schema: 'search',
        handle,
      });
    }
    if (
      config.get<string>('SEARCH_PRODUCT_DELETED_EVENTS_ENABLED') === 'true'
    ) {
      routes.push({
        queue: 'search.product-delete-events',
        eventTypes: ['ProductDeleted'],
        schema: 'search',
        handle,
      });
    }
    this.consumer = new RabbitEventConsumer(
      config.getOrThrow<string>('RABBITMQ_URL'),
      knex,
      correlation,
      logger,
      routes,
    );
  }

  onModuleInit(): void {
    void this.consumer.start();
  }

  onModuleDestroy(): Promise<void> {
    return this.consumer.stop();
  }
}
