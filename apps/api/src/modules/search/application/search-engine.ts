import type { SearchPage, SearchRequest } from '../index';
import type { PendingSearchDocument } from './search.repository';

export interface SearchEngine {
  ensureIndex(): Promise<void>;
  index(document: PendingSearchDocument): Promise<void>;
  search(request: SearchRequest): Promise<SearchPage>;
}
