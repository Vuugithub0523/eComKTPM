import type { SearchPage } from './search.repository';
import {
  SearchClientProxy,
  type SearchEngine,
  type SearchFallback,
} from './search-client.proxy';
import type { SearchCircuitBreakerPolicy } from './search-client.proxy';
import { normalizeSearchRequest } from '../domain/search-query';

describe('SearchClientProxy', () => {
  const page: SearchPage = {
    items: [],
    total: 0,
    facets: { categories: [], brands: [], colors: [], sizes: [] },
    nextAfter: null,
  };
  const request = normalizeSearchRequest({ q: 'desk' });

  it('falls back to PostgreSQL, opens the breaker, and probes after cooldown', async () => {
    let now = 0;
    const elasticsearch: SearchEngine = {
      search: jest
        .fn()
        .mockRejectedValueOnce(new Error('unavailable'))
        .mockRejectedValueOnce(new Error('unavailable'))
        .mockResolvedValue(page),
    };
    const postgres: SearchFallback = {
      search: jest.fn().mockResolvedValue(page),
    };
    const logger = { warn: jest.fn() };
    const policy: SearchCircuitBreakerPolicy = {
      failureThreshold: 2,
      resetTimeoutMs: 1_000,
    };
    const proxy = new SearchClientProxy(
      elasticsearch,
      postgres,
      logger,
      policy,
      () => now,
    );

    expect((await proxy.search(request, undefined)).source).toBe('postgres');
    expect((await proxy.search(request, undefined)).source).toBe('postgres');
    expect((await proxy.search(request, undefined)).source).toBe('postgres');
    expect(elasticsearch.search).toHaveBeenCalledTimes(2);

    now = 1_000;
    expect((await proxy.search(request, undefined)).source).toBe(
      'elasticsearch',
    );
    expect(elasticsearch.search).toHaveBeenCalledTimes(3);
    expect(logger.warn).toHaveBeenCalled();
  });

  it('keeps a PostgreSQL cursor on the same backend', async () => {
    const elasticsearch: SearchEngine = {
      search: jest.fn().mockResolvedValue(page),
    };
    const postgres: SearchFallback = {
      search: jest.fn().mockResolvedValue(page),
    };
    const proxy = new SearchClientProxy(
      elasticsearch,
      postgres,
      { warn: jest.fn() },
      { failureThreshold: 2, resetTimeoutMs: 1_000 },
      Date.now,
    );

    await proxy.search(request, {
      source: 'postgres',
      after: [0, 'product-1'],
    });

    expect(postgres.search).toHaveBeenCalledWith(request, [0, 'product-1']);
    expect(elasticsearch.search).not.toHaveBeenCalled();
  });
});
