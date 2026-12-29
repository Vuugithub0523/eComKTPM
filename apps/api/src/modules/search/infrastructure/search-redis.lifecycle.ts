import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import type { RedisClientType } from 'redis';
import { SEARCH_REDIS } from '../application/search.tokens';

@Injectable()
export class SearchRedisLifecycle implements OnApplicationShutdown {
  constructor(@Inject(SEARCH_REDIS) private readonly redis: RedisClientType) {}

  async onApplicationShutdown(): Promise<void> {
    if (this.redis.isOpen) {
      await this.redis.quit();
    }
  }
}
