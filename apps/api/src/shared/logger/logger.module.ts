import { Global, Module } from '@nestjs/common';
import { CorrelationContext } from './correlation-context';
import { CorrelationMiddleware } from './correlation.middleware';
import { StructuredLogger } from './structured-logger';

@Global()
@Module({
  providers: [CorrelationContext, CorrelationMiddleware, StructuredLogger],
  exports: [CorrelationContext, CorrelationMiddleware, StructuredLogger],
})
export class LoggerModule {}
