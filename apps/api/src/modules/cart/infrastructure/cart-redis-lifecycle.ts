import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import type { RedisClientType } from 'redis';
import { CART_REDIS } from '../application/cart.tokens';

@Injectable()
export class CartRedisLifecycle implements OnApplicationShutdown {
  constructor(@Inject(CART_REDIS) private readonly redis: RedisClientType) {}

  async onApplicationShutdown(): Promise<void> {
    if (this.redis.isOpen) {
      await this.redis.quit();
    }
  }
}
