import type Redis from 'ioredis';
import type { CartStore } from '../application/cart.service';

export class RedisCartStore implements CartStore {
  constructor(private readonly redis: Redis) {}

  read(userId: string): Promise<Record<string, string>> {
    return this.redis.hgetall(this.key(userId));
  }

  async write(userId: string, variantId: string, qty: number): Promise<void> {
    await this.redis.hset(this.key(userId), variantId, String(qty));
  }

  async remove(userId: string, variantId: string): Promise<void> {
    await this.redis.hdel(this.key(userId), variantId);
  }

  async clear(userId: string): Promise<void> {
    await this.redis.del(this.key(userId));
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }

  private key(userId: string): string {
    return `cart:v1:${userId}`;
  }
}
