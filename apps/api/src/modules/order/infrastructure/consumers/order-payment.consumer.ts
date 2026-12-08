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
import { OrderPaymentEventsHandler } from '../../application/consumers/payment-events.handler';
import { ORDER_PAYMENT_EVENTS_HANDLER } from '../../order.tokens';

@Injectable()
export class OrderPaymentConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly consumer: RabbitEventConsumer;

  constructor(
    config: ConfigService,
    @Inject(KNEX) knex: Knex,
    correlation: CorrelationContext,
    logger: StructuredLogger,
    @Inject(ORDER_PAYMENT_EVENTS_HANDLER)
    handler: OrderPaymentEventsHandler,
  ) {
    this.consumer = new RabbitEventConsumer(
      config.getOrThrow<string>('RABBITMQ_URL'),
      knex,
      correlation,
      logger,
      [
        {
          queue: 'order.payment-events',
          eventTypes: ['PaymentSucceeded', 'PaymentFailed'],
          schema: 'order',
          handle: (event, transaction) => handler.handle(event, transaction),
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
