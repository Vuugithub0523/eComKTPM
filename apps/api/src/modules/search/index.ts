// Public API for Search: only the request/result contract and module token.
export { SEARCH_PORT } from './application/search.tokens';
export { SearchModule } from './search.module';
export type {
  SearchFacet,
  SearchItem,
  SearchPort,
  SearchRequest,
  SearchResult,
} from './application/search.ports';
