// Public API for Search: export ports and event contracts here.
import type { ProductEventPayload } from '../../shared/events/contracts';

export type SearchSort =
  'UPDATED_DESC' | 'NAME_ASC' | 'PRICE_ASC' | 'PRICE_DESC';
export type SearchRequest = Readonly<{
  query?: string;
  categoryId?: string;
  brand?: string;
  color?: string;
  size?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: SearchSort;
  limit?: number;
  cursor?: string;
}>;
export type SearchPage = Readonly<{
  items: readonly ProductEventPayload[];
  total: number;
  nextCursor: string | null;
  facets: Readonly<{
    brands: readonly string[];
    categories: readonly string[];
  }>;
}>;

export interface SearchPort {
  search(request: SearchRequest): Promise<SearchPage>;
  reindex(): Promise<number>;
}

export { SEARCH_PORT } from './search.tokens';

// Exposed for application composition; consumers should depend on SEARCH_PORT.
export { SearchModule } from './search.module';
