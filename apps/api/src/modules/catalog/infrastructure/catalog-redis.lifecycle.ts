import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import type { RedisClientType } from 'redis';
import { CATALOG_REDIS } from '../application/catalog.tokens';

@Injectable()
export class CatalogRedisLifecycle implements OnApplicationShutdown {
  constructor(@Inject(CATALOG_REDIS) private readonly redis: RedisClientType) {}

  async onApplicationShutdown(): Promise<void> {
    if (this.redis.isOpen) {
      await this.redis.quit();
    }
  }
}
