import {
  Inject,
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Knex } from 'knex';
import { KNEX } from '../../../../shared/database/database.module';
import { CorrelationContext } from '../../../../shared/logger/correlation-context';
import { StructuredLogger } from '../../../../shared/logger/structured-logger';
import { RabbitEventConsumer } from '../../../../shared/messaging/consumer/rabbit-event-consumer';
import { PaymentOrderEventsHandler } from '../../application/consumers/order-events.handler';
import { PAYMENT_ORDER_EVENTS_HANDLER } from '../../payment.tokens';

@Injectable()
export class PaymentEventsConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly consumer: RabbitEventConsumer;

  constructor(
    config: ConfigService,
    @Inject(KNEX) knex: Knex,
    correlation: CorrelationContext,
    logger: StructuredLogger,
    @Inject(PAYMENT_ORDER_EVENTS_HANDLER)
    handler: PaymentOrderEventsHandler<Knex.Transaction>,
  ) {
    this.consumer = new RabbitEventConsumer(
      config.getOrThrow<string>('RABBITMQ_URL'),
      knex,
      correlation,
      logger,
      [
        {
          queue: 'payment.order-events',
          eventTypes: ['OrderCreated', 'OrderCancelled'],
          schema: 'payment',
          handle: (event) => handler.handle(event),
        },
      ],
    );
  }

  onModuleInit(): void {
    void this.consumer.start();
  }

  onModuleDestroy(): Promise<void> {
    return this.consumer.stop();
  }
}
