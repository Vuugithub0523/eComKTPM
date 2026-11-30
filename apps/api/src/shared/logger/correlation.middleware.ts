import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { Injectable, type NestMiddleware } from '@nestjs/common';
import { CorrelationContext } from './correlation-context';

@Injectable()
export class CorrelationMiddleware implements NestMiddleware {
  constructor(private readonly context: CorrelationContext) {}

  use(request: Request, response: Response, next: NextFunction): void {
    const header = request.header('x-correlation-id');
    const correlationId = header?.trim() || randomUUID();
    response.setHeader('x-correlation-id', correlationId);
    this.context.run(correlationId, next);
  }
}
