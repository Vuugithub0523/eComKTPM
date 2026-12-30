import type { ProductEventPayload } from '../../../shared/events/contracts';
import type { SearchPage, SearchRequest } from '../index';

export type PendingSearchDocument = Readonly<{
  productId: string;
  version: number;
  document: ProductEventPayload;
}>;

export interface SearchRepository {
  apply(document: ProductEventPayload, transaction: unknown): Promise<void>;
  upsertForReindex(document: ProductEventPayload): Promise<void>;
  pending(limit: number): Promise<PendingSearchDocument[]>;
  markIndexed(productId: string, version: number): Promise<void>;
  searchPostgres(request: SearchRequest): Promise<SearchPage>;
}
