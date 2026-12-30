import type { SearchPage, SearchRequest } from '../index';
import type { PendingSearchDocument } from './search.repository';
import type { SearchEngine } from './search-engine';

/** Proxy with a small circuit breaker; fallback policy belongs to SearchService. */
export class SearchEngineProxy implements SearchEngine {
  private failures = 0;
  private openUntil = 0;
  private probeInFlight = false;

  constructor(
    private readonly target: SearchEngine,
    private readonly failureThreshold = 3,
    private readonly resetMs = 10_000,
  ) {}

  ensureIndex(): Promise<void> {
    return this.target.ensureIndex();
  }
  index(document: PendingSearchDocument): Promise<void> {
    return this.target.index(document);
  }

  async search(request: SearchRequest): Promise<SearchPage> {
    const now = Date.now();
    if (this.openUntil > now)
      throw new Error('Elasticsearch circuit breaker is open');
    if (this.openUntil !== 0) {
      if (this.probeInFlight)
        throw new Error('Elasticsearch circuit breaker probe is in progress');
      this.probeInFlight = true;
    }
    try {
      const result = await this.target.search(request);
      this.failures = 0;
      this.openUntil = 0;
      return result;
    } catch (error) {
      this.failures += 1;
      if (this.failures >= this.failureThreshold)
        this.openUntil = Date.now() + this.resetMs;
      throw error;
    } finally {
      this.probeInFlight = false;
    }
  }
}
