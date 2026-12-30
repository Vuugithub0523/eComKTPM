import type { CatalogPort } from '../../catalog';
import type { ProductEventPayload } from '../../../shared/events/contracts';
import type { SearchPage, SearchRequest } from '../index';
import type { SearchCache } from './search-cache';
import type { SearchEngine } from './search-engine';
import type { SearchRepository } from './search.repository';
import { SearchService } from './search.service';

const page: SearchPage = {
  items: [],
  total: 0,
  nextCursor: null,
  facets: { brands: [], categories: [] },
};

describe('SearchService', () => {
  it('falls back to the Search-owned PostgreSQL projection and caches that result', async () => {
    const request: SearchRequest = { query: 'demo', limit: 10 };
    const cache: SearchCache = {
      read: jest.fn().mockResolvedValue({ key: 'search:result:v1:1:hash' }),
      write: jest.fn().mockResolvedValue(undefined),
      invalidate: jest.fn().mockResolvedValue(undefined),
    };
    const engine: SearchEngine = {
      ensureIndex: jest.fn().mockResolvedValue(undefined),
      index: jest.fn().mockResolvedValue(undefined),
      search: jest
        .fn()
        .mockRejectedValue(new Error('Elasticsearch unavailable')),
    };
    const repository: SearchRepository = {
      apply: jest.fn().mockResolvedValue(undefined),
      upsertForReindex: jest.fn().mockResolvedValue(undefined),
      pending: jest.fn().mockResolvedValue([]),
      markIndexed: jest.fn().mockResolvedValue(undefined),
      searchPostgres: jest.fn().mockResolvedValue(page),
    };
    const catalog = {
      listSearchableProducts: jest.fn(),
      listProductsForReindex: jest.fn(),
    } as unknown as CatalogPort;
    const service = new SearchService(catalog, repository, engine, cache);

    await expect(service.search(request)).resolves.toEqual(page);
    expect(repository.searchPostgres).toHaveBeenCalledWith(request);
    expect(cache.write).toHaveBeenCalledWith('search:result:v1:1:hash', page);
  });

  it('reuses a cache hit without contacting either search backend', async () => {
    const request: SearchRequest = { categoryId: 'category-1' };
    const cache: SearchCache = {
      read: jest.fn().mockResolvedValue({ key: 'cache-key', page }),
      write: jest.fn(),
      invalidate: jest.fn(),
    };
    const engine = {
      search: jest.fn(),
      ensureIndex: jest.fn(),
      index: jest.fn(),
    } as unknown as SearchEngine;
    const repository = {
      searchPostgres: jest.fn(),
    } as unknown as SearchRepository;
    const catalog = {
      listSearchableProducts: jest.fn(),
      listProductsForReindex: jest.fn(),
    } as unknown as CatalogPort;

    await expect(
      new SearchService(catalog, repository, engine, cache).search(request),
    ).resolves.toEqual(page);
    expect(engine.search).not.toHaveBeenCalled();
    expect(repository.searchPostgres).not.toHaveBeenCalled();
  });

  it('reindexes every product state through the public CatalogPort cursor pages', async () => {
    const documents = [
      { productId: 'active', version: 1, status: 'ACTIVE' },
      { productId: 'archived', version: 2, status: 'ARCHIVED' },
    ] as ProductEventPayload[];
    const catalog = {
      listProductsForReindex: jest
        .fn()
        .mockResolvedValueOnce({ items: [documents[0]], nextCursor: 'next' })
        .mockResolvedValueOnce({ items: [documents[1]], nextCursor: null }),
    } as unknown as CatalogPort;
    const repository = {
      upsertForReindex: jest.fn().mockResolvedValue(undefined),
    } as unknown as SearchRepository;
    const engine = {
      search: jest.fn(),
      ensureIndex: jest.fn(),
      index: jest.fn(),
    } as unknown as SearchEngine;

    await expect(
      new SearchService(catalog, repository, engine).reindex(),
    ).resolves.toBe(2);
    expect(catalog.listProductsForReindex).toHaveBeenNthCalledWith(
      1,
      null,
      100,
    );
    expect(catalog.listProductsForReindex).toHaveBeenNthCalledWith(
      2,
      'next',
      100,
    );
    expect(repository.upsertForReindex).toHaveBeenNthCalledWith(
      1,
      documents[0],
    );
    expect(repository.upsertForReindex).toHaveBeenNthCalledWith(
      2,
      documents[1],
    );
  });
});
