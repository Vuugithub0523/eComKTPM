import {
  Inject,
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { StructuredLogger } from '../../../shared/logger/structured-logger';
import type { SearchRepository } from '../application/search.repository';
import type { SearchEngine } from '../application/search-engine';
import { SEARCH_ENGINE, SEARCH_REPOSITORY } from '../search.tokens';

@Injectable()
export class SearchIndexWorker implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    @Inject(SEARCH_REPOSITORY) private readonly repository: SearchRepository,
    @Inject(SEARCH_ENGINE) private readonly engine: SearchEngine,
    private readonly logger: StructuredLogger,
  ) {}

  onModuleInit(): void {
    void this.engine.ensureIndex().catch((error: unknown) => {
      this.logger.warn(
        `Elasticsearch index initialization deferred: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    });
    void this.flush();
    this.timer = setInterval(() => void this.flush(), 2_000);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async flush(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      for (const document of await this.repository.pending(100)) {
        await this.engine.index(document);
        await this.repository.markIndexed(document.productId, document.version);
      }
    } catch (error) {
      this.logger.warn(
        `Search index worker deferred a batch: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    } finally {
      this.running = false;
    }
  }
}
