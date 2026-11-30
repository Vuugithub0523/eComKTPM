import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { AppConfigModule } from './shared/config/app-config.module';
import { DatabaseModule } from './shared/database/database.module';
import { AuthModule } from './shared/auth/auth.module';
import { CorrelationMiddleware } from './shared/logger/correlation.middleware';
import { LoggerModule } from './shared/logger/logger.module';
import { OutboxRelayWorker } from './shared/messaging/outbox/outbox-relay-worker';
import { RabbitMessagingModule } from './shared/messaging/outbox/rabbit-messaging.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    AppConfigModule,
    AuthModule,
    CqrsModule,
    DatabaseModule,
    LoggerModule,
    RabbitMessagingModule,
  ],
  controllers: [HealthController],
  providers: [OutboxRelayWorker],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationMiddleware).forRoutes('*');
  }
}
