import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { RedisClientType } from 'redis';
import { StructuredLogger } from '../../../shared/logger/structured-logger';
import type {
  SearchItem,
  SearchPort,
  SearchRequest,
  SearchResult,
} from './search.ports';
import {
  SEARCH_CACHE_TTL_SECONDS,
  SEARCH_INVENTORY_EVENTS_ENABLED,
  SEARCH_REDIS,
} from './search.tokens';
import {
  createSearchCursor,
  normalizeSearchRequest,
  parseSearchCursor,
} from '../domain/search-query';
import { SearchClientProxy } from './search-client.proxy';
import { SearchIndexingWorker } from '../infrastructure/search-indexing.worker';
import { InvalidSearchRequestError } from './search.errors';
import { CursorPageIterator } from '../domain/cursor-page-iterator';

export type SearchCacheClient = Pick<RedisClientType, 'get' | 'set'>;
export type SearchReindexOperations = Pick<
  SearchIndexingWorker,
  'requestFullReindex'
>;
export type SearchQueryOperations = Pick<SearchClientProxy, 'search'>;

@Injectable()
export class SearchService implements SearchPort {
  constructor(
    @Inject(SEARCH_REDIS) private readonly redis: SearchCacheClient,
    @Inject(SearchClientProxy) private readonly proxy: SearchQueryOperations,
    @Inject(SearchIndexingWorker)
    private readonly indexingWorker: SearchReindexOperations,
    @Inject(SEARCH_CACHE_TTL_SECONDS)
    private readonly cacheTtlSeconds: number,
    @Inject(SEARCH_INVENTORY_EVENTS_ENABLED)
    private readonly inventoryEventsEnabled: boolean,
    @Inject(StructuredLogger)
    private readonly logger: Pick<StructuredLogger, 'warn'>,
  ) {}

  async search(input: SearchRequest): Promise<SearchResult> {
    const request = normalizeSearchRequest(input);
    if (request.inStock !== undefined && !this.inventoryEventsEnabled) {
      throw new InvalidSearchRequestError(
        'Availability filtering is disabled until InventoryUpdated is approved',
      );
    }
    const cursor = parseSearchCursor(request.cursor, request);
    const cacheKey = this.cacheKey(request);
    const cached = await this.readCache(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.proxy.search(request, cursor);
    const nextCursor = result.page.nextAfter
      ? createSearchCursor(request, result.page.nextAfter, result.source)
      : null;
    const response: SearchResult = {
      items: result.page.items,
      total: result.page.total,
      facets: result.page.facets,
      nextCursor,
    };
    await this.writeCache(cacheKey, response);
    return response;
  }

  iterate(input: SearchRequest): AsyncIterable<SearchItem> {
    return new CursorPageIterator(async (cursor) => {
      const page = await this.search({
        ...input,
        ...(cursor !== undefined ? { cursor } : {}),
      });
      return { items: page.items, nextCursor: page.nextCursor };
    }, input.cursor);
  }

  requestReindex(): Promise<number> {
    return this.indexingWorker.requestFullReindex();
  }

  private cacheKey(request: ReturnType<typeof normalizeSearchRequest>): string {
    const digest = createHash('sha256')
      .update(JSON.stringify(request))
      .digest('hex');
    return `search:results:${digest}`;
  }

  private async readCache(key: string): Promise<SearchResult | null> {
    try {
      const value = await this.redis.get(key);
      if (!value) {
        return null;
      }
      const parsed: unknown = JSON.parse(value);
      if (!isSearchResult(parsed)) {
        throw new Error('Cached Search result has an invalid shape');
      }
      return parsed;
    } catch (error) {
      this.logger.warn(
        'Search Redis cache read failed; querying source',
        error,
      );
      return null;
    }
  }

  private async writeCache(key: string, value: SearchResult): Promise<void> {
    try {
      await this.redis.set(key, JSON.stringify(value), {
        EX: this.cacheTtlSeconds,
      });
    } catch (error) {
      this.logger.warn('Search Redis cache write failed', error);
    }
  }
}

function isSearchResult(value: unknown): value is SearchResult {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const result = value as Record<string, unknown>;
  const facets =
    result.facets && typeof result.facets === 'object'
      ? (result.facets as Record<string, unknown>)
      : null;
  return (
    Array.isArray(result.items) &&
    result.items.every(isSearchItem) &&
    typeof result.total === 'number' &&
    Number.isSafeInteger(result.total) &&
    result.total >= 0 &&
    facets !== null &&
    isFacetList(facets.categories) &&
    isFacetList(facets.brands) &&
    isFacetList(facets.colors) &&
    isFacetList(facets.sizes) &&
    (result.nextCursor === null || typeof result.nextCursor === 'string')
  );
}

function isFacetList(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every((facet) => {
      if (!facet || typeof facet !== 'object') {
        return false;
      }
      const item = facet as Record<string, unknown>;
      return (
        typeof item.value === 'string' &&
        typeof item.count === 'number' &&
        Number.isSafeInteger(item.count) &&
        item.count >= 0
      );
    })
  );
}

function isSearchItem(value: unknown): boolean {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const item = value as Record<string, unknown>;
  return (
    typeof item.productId === 'string' &&
    typeof item.name === 'string' &&
    typeof item.category === 'string' &&
    typeof item.brand === 'string' &&
    (item.mainImage === null || typeof item.mainImage === 'string') &&
    typeof item.minPrice === 'number' &&
    typeof item.maxPrice === 'number'
  );
}
