import {
  Inject,
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { StructuredLogger } from '../../../shared/logger/structured-logger';
import type { SearchRepository } from '../application/search.repository';
import {
  SEARCH_ELASTICSEARCH,
  SEARCH_INDEXER_POLL_MS,
  SEARCH_REPOSITORY,
} from '../application/search.tokens';
import type { ElasticsearchSearchClient } from './elasticsearch-search.client';
import { CursorPageIterator } from '../domain/cursor-page-iterator';

@Injectable()
export class SearchIndexingWorker implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private indexReady = false;

  constructor(
    @Inject(SEARCH_REPOSITORY)
    private readonly repository: SearchRepository,
    @Inject(SEARCH_ELASTICSEARCH)
    private readonly elasticsearch: ElasticsearchSearchClient,
    private readonly logger: StructuredLogger,
    @Inject(SEARCH_INDEXER_POLL_MS)
    private readonly pollIntervalMs: number,
  ) {
    if (!Number.isSafeInteger(pollIntervalMs) || pollIntervalMs < 100) {
      throw new Error('SEARCH_INDEXER_POLL_MS must be at least 100');
    }
  }

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.runOnce();
    }, this.pollIntervalMs);
    this.timer.unref();
    void this.runOnce();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  async requestFullReindex(): Promise<number> {
    const count = await this.repository.requestReindex();
    void this.runOnce();
    return count;
  }

  private async runOnce(): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;
    try {
      if (!this.indexReady) {
        await this.elasticsearch.ensureIndex();
        this.indexReady = true;
      }
      const documents = new CursorPageIterator((cursor) =>
        this.repository.getPendingDocumentsPage(100, cursor),
      );
      for await (const document of documents) {
        await this.elasticsearch.indexDocument(document);
        await this.repository.markIndexed(document.productId, document.version);
      }
    } catch (error) {
      this.logger.error(
        'Search indexing batch failed; it will be retried',
        error,
      );
    } finally {
      this.running = false;
    }
  }
}
