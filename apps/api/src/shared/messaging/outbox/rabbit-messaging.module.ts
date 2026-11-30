import { Global, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StructuredLogger } from '../../logger/structured-logger';
import { RabbitEventPublisher } from './rabbit-event-publisher';

export const RABBIT_EVENT_PUBLISHER = Symbol('RABBIT_EVENT_PUBLISHER');

class RabbitPublisherShutdown implements OnApplicationShutdown {
  constructor(private readonly publisher: RabbitEventPublisher) {}

  async onApplicationShutdown(): Promise<void> {
    await this.publisher.close();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: RABBIT_EVENT_PUBLISHER,
      inject: [ConfigService, StructuredLogger],
      useFactory: (
        config: ConfigService,
        logger: StructuredLogger,
      ): RabbitEventPublisher =>
        new RabbitEventPublisher(
          config.getOrThrow<string>('RABBITMQ_URL'),
          logger,
        ),
    },
    {
      provide: RabbitPublisherShutdown,
      inject: [RABBIT_EVENT_PUBLISHER],
      useFactory: (publisher: RabbitEventPublisher) =>
        new RabbitPublisherShutdown(publisher),
    },
  ],
  exports: [RABBIT_EVENT_PUBLISHER],
})
export class RabbitMessagingModule {}
