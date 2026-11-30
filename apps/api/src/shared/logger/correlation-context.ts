import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';

@Injectable()
export class CorrelationContext {
  private readonly storage = new AsyncLocalStorage<string>();

  get correlationId(): string | undefined {
    return this.storage.getStore();
  }

  run<T>(correlationId: string | undefined, callback: () => T): T {
    return this.storage.run(correlationId ?? randomUUID(), callback);
  }
}
