import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import type { Knex } from 'knex';
import { KNEX } from '../../shared/database/database.module';
import { CatalogModule, CATALOG_PORT } from '../catalog';
import type { CatalogPort } from '../catalog';
import { SearchService } from './application/search.service';
import { SearchEngineProxy } from './application/search-engine.proxy';
import { ProductEventsHandler } from './application/product-events.handler';
import { KnexSearchRepository } from './infrastructure/knex-search.repository';
import { ElasticsearchClient } from './infrastructure/elasticsearch.client';
import { SearchProductEventsConsumer } from './infrastructure/product-events.consumer';
import { SearchIndexWorker } from './infrastructure/search-index.worker';
import { SearchController } from './presentation/search.controller';
import { RedisSearchCache } from './infrastructure/redis-search-cache';
import {
  SEARCH_CACHE,
  SEARCH_ENGINE,
  SEARCH_PORT,
  SEARCH_REPOSITORY,
} from './search.tokens';
import type { SearchCache } from './application/search-cache';

@Module({
  imports: [CatalogModule],
  controllers: [SearchController],
  providers: [
    {
      provide: SEARCH_REPOSITORY,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexSearchRepository(knex),
    },
    {
      provide: SEARCH_ENGINE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new SearchEngineProxy(
          new ElasticsearchClient(
            config.getOrThrow<string>('ELASTICSEARCH_URL'),
          ),
        ),
    },
    {
      provide: SEARCH_CACHE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new RedisSearchCache(
          new Redis(config.getOrThrow<string>('REDIS_URL'), {
            connectTimeout: 300,
            maxRetriesPerRequest: 1,
            enableReadyCheck: true,
            enableOfflineQueue: false,
          }),
        ),
    },
    {
      provide: ProductEventsHandler,
      inject: [SEARCH_REPOSITORY, SEARCH_CACHE],
      useFactory: (repository: KnexSearchRepository, cache: SearchCache) =>
        new ProductEventsHandler(repository, cache),
    },
    SearchProductEventsConsumer,
    SearchIndexWorker,
    {
      provide: SEARCH_PORT,
      inject: [CATALOG_PORT, SEARCH_REPOSITORY, SEARCH_ENGINE, SEARCH_CACHE],
      useFactory: (
        catalog: CatalogPort,
        repository: KnexSearchRepository,
        engine: SearchEngineProxy,
        cache: SearchCache,
      ) => new SearchService(catalog, repository, engine, cache),
    },
  ],
  exports: [SEARCH_PORT],
})
export class SearchModule {}
