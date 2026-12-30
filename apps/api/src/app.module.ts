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
import { IdentityModule } from './modules/identity/identity.module';
import { OrderModule } from './modules/order/order.module';
import { PaymentModule } from './modules/payment/payment.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { PricingModule } from './modules/pricing/pricing.module';
import { CartModule } from './modules/cart/cart.module';
import { SearchModule } from './modules/search/search.module';

@Module({
  imports: [
    AppConfigModule,
    AuthModule,
    CqrsModule,
    DatabaseModule,
    LoggerModule,
    RabbitMessagingModule,
    IdentityModule,
    OrderModule,
    PaymentModule,
    CatalogModule,
    PricingModule,
    CartModule,
    SearchModule,
  ],
  controllers: [HealthController],
  providers: [OutboxRelayWorker],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationMiddleware).forRoutes('*');
  }
}
