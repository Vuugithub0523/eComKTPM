import type { SearchPage } from './search.repository';
import type {
  SearchCacheClient,
  SearchQueryOperations,
  SearchReindexOperations,
} from './search.service';
import { SearchService } from './search.service';
import {
  normalizeSearchRequest,
  parseSearchCursor,
} from '../domain/search-query';

describe('SearchService', () => {
  const page: SearchPage = {
    items: [
      {
        productId: 'product-1',
        name: 'Desk',
        category: 'Furniture',
        brand: 'Acme',
        mainImage: null,
        minPrice: 100,
        maxPrice: 200,
      },
    ],
    total: 1,
    facets: {
      categories: [{ value: 'Furniture', count: 1 }],
      brands: [{ value: 'Acme', count: 1 }],
      colors: [],
      sizes: [],
    },
    nextAfter: [0.8, 'product-1'],
  };

  it('caches the backend page and creates a backend-bound cursor', async () => {
    const redis: jest.Mocked<SearchCacheClient> = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue('OK'),
    };
    const proxy: jest.Mocked<SearchQueryOperations> = {
      search: jest.fn().mockResolvedValue({
        page,
        source: 'postgres',
      }),
    };
    const indexing: jest.Mocked<SearchReindexOperations> = {
      requestFullReindex: jest.fn().mockResolvedValue(1),
    };
    const logger = { warn: jest.fn() };
    const service = new SearchService(
      redis,
      proxy,
      indexing,
      45,
      false,
      logger,
    );

    const result = await service.search({ q: 'Desk' });

    expect(result.items).toEqual(page.items);
    expect(redis.set).toHaveBeenCalledWith(
      expect.stringMatching(/^search:results:/),
      JSON.stringify(result),
      { EX: 45 },
    );
    expect(
      parseSearchCursor(result.nextCursor ?? undefined, {
        ...normalizeSearchRequest({ q: 'Desk' }),
      }),
    ).toEqual({
      source: 'postgres',
      after: [0.8, 'product-1'],
    });
  });

  it('uses a cached result without querying either search backend', async () => {
    const cached = {
      items: [],
      total: 0,
      facets: { categories: [], brands: [], colors: [], sizes: [] },
      nextCursor: null,
    };
    const redis: jest.Mocked<SearchCacheClient> = {
      get: jest.fn().mockResolvedValue(JSON.stringify(cached)),
      set: jest.fn().mockResolvedValue('OK'),
    };
    const proxy: jest.Mocked<SearchQueryOperations> = {
      search: jest.fn(),
    };
    const indexing: jest.Mocked<SearchReindexOperations> = {
      requestFullReindex: jest.fn(),
    };
    const service = new SearchService(redis, proxy, indexing, 60, false, {
      warn: jest.fn(),
    });

    await expect(service.search({ q: 'Desk' })).resolves.toEqual(cached);
    expect(proxy.search).not.toHaveBeenCalled();
  });

  it('iterates API results through subsequent cursor pages', async () => {
    const redis: jest.Mocked<SearchCacheClient> = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue('OK'),
    };
    const proxy: jest.Mocked<SearchQueryOperations> = {
      search: jest
        .fn()
        .mockResolvedValueOnce({ page, source: 'postgres' })
        .mockResolvedValueOnce({
          page: { ...page, items: [], nextAfter: null },
          source: 'postgres',
        }),
    };
    const indexing: jest.Mocked<SearchReindexOperations> = {
      requestFullReindex: jest.fn(),
    };
    const service = new SearchService(redis, proxy, indexing, 60, false, {
      warn: jest.fn(),
    });
    const items = [];

    for await (const item of service.iterate({ q: 'Desk' })) {
      items.push(item);
    }

    expect(items).toEqual(page.items);
    expect(proxy.search).toHaveBeenCalledTimes(2);
  });

  it('rejects availability filtering while its event contract is disabled', async () => {
    const redis: jest.Mocked<SearchCacheClient> = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue('OK'),
    };
    const proxy: jest.Mocked<SearchQueryOperations> = {
      search: jest.fn(),
    };
    const indexing: jest.Mocked<SearchReindexOperations> = {
      requestFullReindex: jest.fn(),
    };
    const service = new SearchService(redis, proxy, indexing, 60, false, {
      warn: jest.fn(),
    });

    await expect(service.search({ inStock: true })).rejects.toThrow(
      'Availability filtering is disabled until InventoryUpdated is approved',
    );
    expect(proxy.search).not.toHaveBeenCalled();
  });
});
