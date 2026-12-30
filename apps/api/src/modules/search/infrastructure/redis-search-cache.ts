import { createHash } from 'node:crypto';
import type Redis from 'ioredis';
import type { SearchPage, SearchRequest } from '../index';
import type {
  SearchCache,
  SearchCacheEntry,
} from '../application/search-cache';

const GENERATION_KEY = 'search:cache:v1:generation';
const RESULT_PREFIX = 'search:result:v1';
const TTL_SECONDS = 3;

export class RedisSearchCache implements SearchCache {
  constructor(private readonly redis: Redis) {}

  async read(request: SearchRequest): Promise<SearchCacheEntry> {
    const generation = (await this.redis.get(GENERATION_KEY)) ?? '0';
    const digest = createHash('sha256')
      .update(JSON.stringify(request))
      .digest('hex');
    const key = `${RESULT_PREFIX}:${generation}:${digest}`;
    const value = await this.redis.get(key);
    return { key, ...(value ? { page: JSON.parse(value) as SearchPage } : {}) };
  }

  async write(key: string, page: SearchPage): Promise<void> {
    await this.redis.set(key, JSON.stringify(page), 'EX', TTL_SECONDS);
  }

  async invalidate(): Promise<void> {
    await this.redis.incr(GENERATION_KEY);
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }
}
