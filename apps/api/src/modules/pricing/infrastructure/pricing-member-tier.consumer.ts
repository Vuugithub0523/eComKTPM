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
import { MemberTierEventsHandler } from '../application/member-tier-events.handler';

@Injectable()
export class PricingMemberTierConsumer
  implements OnModuleInit, OnModuleDestroy
{
  private readonly consumer: RabbitEventConsumer;

  constructor(
    config: ConfigService,
    @Inject(KNEX) knex: Knex,
    correlation: CorrelationContext,
    logger: StructuredLogger,
    handler: MemberTierEventsHandler,
  ) {
    this.consumer = new RabbitEventConsumer(
      config.getOrThrow<string>('RABBITMQ_URL'),
      knex,
      correlation,
      logger,
      [
        {
          queue: 'pricing.member-tier-events',
          eventTypes: ['UserRegistered', 'MemberTierChanged'],
          schema: 'pricing',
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
