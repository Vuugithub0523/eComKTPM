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
import { CartModule } from './modules/cart';
import { CatalogModule } from './modules/catalog';
import { IdentityModule } from './modules/identity/identity.module';
import { OrderModule } from './modules/order/order.module';
import { PaymentModule } from './modules/payment/payment.module';
import { PricingModule } from './modules/pricing';
import { SearchModule } from './modules/search';

@Module({
  imports: [
    AppConfigModule,
    AuthModule,
    CqrsModule,
    DatabaseModule,
    LoggerModule,
    RabbitMessagingModule,
    CartModule,
    CatalogModule,
    PricingModule,
    SearchModule,
    IdentityModule,
    OrderModule,
    PaymentModule,
  ],
  controllers: [HealthController],
  providers: [OutboxRelayWorker],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationMiddleware).forRoutes('*');
  }
}
