import { Inject, Injectable } from '@nestjs/common';
import { StructuredLogger } from '../../../shared/logger/structured-logger';
import type { SearchPage, SearchRepository } from './search.repository';
import type { ElasticsearchSearchClient } from '../infrastructure/elasticsearch-search.client';
import type {
  NormalizedSearchRequest,
  ParsedSearchCursor,
} from '../domain/search-query';
import {
  SEARCH_CIRCUIT_BREAKER,
  SEARCH_CLOCK,
  SEARCH_ELASTICSEARCH,
  SEARCH_REPOSITORY,
} from './search.tokens';

type SearchBackend = 'elasticsearch' | 'postgres';

export type SearchEngine = Pick<ElasticsearchSearchClient, 'search'>;
export type SearchFallback = Pick<SearchRepository, 'search'>;

export type SearchCircuitBreakerPolicy = Readonly<{
  failureThreshold: number;
  resetTimeoutMs: number;
}>;

@Injectable()
export class SearchClientProxy {
  private failures = 0;
  private openUntil = 0;
  private probeInProgress = false;

  constructor(
    @Inject(SEARCH_ELASTICSEARCH)
    private readonly elasticsearch: SearchEngine,
    @Inject(SEARCH_REPOSITORY)
    private readonly postgres: SearchFallback,
    @Inject(StructuredLogger)
    private readonly logger: Pick<StructuredLogger, 'warn'>,
    @Inject(SEARCH_CIRCUIT_BREAKER)
    private readonly policy: SearchCircuitBreakerPolicy,
    @Inject(SEARCH_CLOCK)
    private readonly now: () => number,
  ) {
    if (
      !Number.isSafeInteger(policy.failureThreshold) ||
      policy.failureThreshold < 1
    ) {
      throw new Error('SEARCH_CIRCUIT_BREAKER_THRESHOLD must be positive');
    }
    if (
      !Number.isSafeInteger(policy.resetTimeoutMs) ||
      policy.resetTimeoutMs < 1
    ) {
      throw new Error('SEARCH_CIRCUIT_BREAKER_RESET_MS must be positive');
    }
  }

  async search(
    request: NormalizedSearchRequest,
    cursor: ParsedSearchCursor | undefined,
  ): Promise<{ page: SearchPage; source: SearchBackend }> {
    if (cursor?.source === 'postgres') {
      return {
        page: await this.postgres.search(request, cursor.after),
        source: 'postgres',
      };
    }

    const now = this.now();
    if (this.openUntil > now) {
      this.logger.warn(
        'Search circuit breaker is open; using PostgreSQL fallback',
      );
      return this.fallback(request, undefined);
    }
    if (this.openUntil > 0 && this.probeInProgress) {
      this.logger.warn(
        'Search circuit breaker probe is in progress; using PostgreSQL fallback',
      );
      return this.fallback(request, undefined);
    }

    const probing = this.openUntil > 0;
    if (probing) {
      this.probeInProgress = true;
    }
    try {
      const page = await this.elasticsearch.search(
        request,
        cursor?.source === 'elasticsearch' ? cursor.after : undefined,
      );
      this.failures = 0;
      this.openUntil = 0;
      return { page, source: 'elasticsearch' };
    } catch (error) {
      this.failures += 1;
      if (probing || this.failures >= this.policy.failureThreshold) {
        this.openUntil = this.now() + this.policy.resetTimeoutMs;
      }
      this.logger.warn(
        'Elasticsearch search failed; using PostgreSQL fallback',
        error,
      );
      return this.fallback(request, undefined);
    } finally {
      if (probing) {
        this.probeInProgress = false;
      }
    }
  }

  private async fallback(
    request: NormalizedSearchRequest,
    after: readonly (number | string)[] | undefined,
  ): Promise<{ page: SearchPage; source: SearchBackend }> {
    return {
      page: await this.postgres.search(request, after),
      source: 'postgres',
    };
  }
}
