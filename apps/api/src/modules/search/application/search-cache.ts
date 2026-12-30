import type { SearchPage, SearchRequest } from '../index';

export type SearchCacheEntry = Readonly<{ key: string; page?: SearchPage }>;

export interface SearchCache {
  read(request: SearchRequest): Promise<SearchCacheEntry>;
  write(key: string, page: SearchPage): Promise<void>;
  invalidate(): Promise<void>;
}
