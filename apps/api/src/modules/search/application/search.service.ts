import type { CatalogPort } from '../../catalog';
import type { ProductEventPayload } from '../../../shared/events/contracts';
import type { SearchPort, SearchRequest } from '../index';
import type { SearchRepository } from './search.repository';
import type { SearchCache } from './search-cache';
import type { SearchEngine } from './search-engine';

async function withTimeout<T>(
  task: Promise<T>,
  milliseconds: number,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error('Search cache request timed out')),
          milliseconds,
        );
        timer.unref();
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export class SearchService implements SearchPort {
  constructor(
    private readonly catalog: CatalogPort,
    private readonly repository: SearchRepository,
    private readonly engine: SearchEngine,
    private readonly cache?: SearchCache,
  ) {}

  async search(request: SearchRequest) {
    if (request.minPrice !== undefined && request.minPrice < 0)
      throw new Error('minPrice must be non-negative');
    if (request.maxPrice !== undefined && request.maxPrice < 0)
      throw new Error('maxPrice must be non-negative');
    if (
      request.minPrice !== undefined &&
      request.maxPrice !== undefined &&
      request.minPrice > request.maxPrice
    ) {
      throw new Error('minPrice cannot exceed maxPrice');
    }
    let cacheKey: string | undefined;
    try {
      const cached = this.cache
        ? await withTimeout(this.cache.read(request), 150)
        : undefined;
      cacheKey = cached?.key;
      if (cached?.page) return cached.page;
    } catch {
      // Redis is an optional read cache; search continues when it is unavailable.
    }

    let result;
    try {
      result = await this.engine.search(request);
    } catch {
      result = await this.repository.searchPostgres(request);
    }
    if (cacheKey) {
      try {
        await withTimeout(this.cache!.write(cacheKey, result), 100);
      } catch {
        /* Cache writes must not turn a successful search into an error. */
      }
    }
    return result;
  }

  async reindex(): Promise<number> {
    let cursor: string | null = null;
    let count = 0;
    do {
      const page = await this.catalog.listProductsForReindex(cursor, 100);
      for (const document of page.items) {
        await this.repository.upsertForReindex(document as ProductEventPayload);
        count += 1;
      }
      cursor = page.nextCursor;
    } while (cursor);
    return count;
  }
}
