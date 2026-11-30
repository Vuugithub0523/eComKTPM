import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AppConfigModule } from './shared/config/app-config.module';
import { CorrelationContext } from './shared/logger/correlation-context';
import { CorrelationMiddleware } from './shared/logger/correlation.middleware';
import { StructuredLogger } from './shared/logger/structured-logger';
import { HealthController } from './health.controller';

@Module({
  imports: [AppConfigModule],
  controllers: [HealthController],
  providers: [CorrelationContext, CorrelationMiddleware, StructuredLogger],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationMiddleware).forRoutes('*');
  }
}
