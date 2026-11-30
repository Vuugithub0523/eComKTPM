import { Injectable, type LoggerService } from '@nestjs/common';
import { CorrelationContext } from './correlation-context';

@Injectable()
export class StructuredLogger implements LoggerService {
  constructor(private readonly correlation: CorrelationContext) {}

  log(message: unknown, ...optionalParams: unknown[]): void {
    this.write('info', message, optionalParams);
  }

  error(message: unknown, ...optionalParams: unknown[]): void {
    this.write('error', message, optionalParams);
  }

  warn(message: unknown, ...optionalParams: unknown[]): void {
    this.write('warn', message, optionalParams);
  }

  debug(message: unknown, ...optionalParams: unknown[]): void {
    this.write('debug', message, optionalParams);
  }

  verbose(message: unknown, ...optionalParams: unknown[]): void {
    this.write('trace', message, optionalParams);
  }

  private write(level: string, message: unknown, context: unknown[]): void {
    const record = {
      timestamp: new Date().toISOString(),
      level,
      message: String(message),
      ...(context.length > 0
        ? {
            context: context.map((item) =>
              item instanceof Error
                ? { name: item.name, message: item.message, stack: item.stack }
                : item,
            ),
          }
        : {}),
      ...(this.correlation.correlationId
        ? { correlationId: this.correlation.correlationId }
        : {}),
    };
    console.log(JSON.stringify(record));
  }
}
