import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from 'redis';
import type { RedisClientType } from 'redis';
import type { Knex } from 'knex';
import { KNEX } from '../../shared/database/database.module';
import { StructuredLogger } from '../../shared/logger/structured-logger';
import { SearchEventsHandler } from './application/search-events.handler';
import { SearchClientProxy } from './application/search-client.proxy';
import { SearchService } from './application/search.service';
import {
  SEARCH_CACHE_TTL_SECONDS,
  SEARCH_CLOCK,
  SEARCH_CIRCUIT_BREAKER,
  SEARCH_ELASTICSEARCH,
  SEARCH_INDEXER_POLL_MS,
  SEARCH_INVENTORY_EVENTS_ENABLED,
  SEARCH_PORT,
  SEARCH_REDIS,
  SEARCH_REPOSITORY,
} from './application/search.tokens';
import { SearchEventsConsumer } from './infrastructure/search-events.consumer';
import { ElasticsearchSearchClient } from './infrastructure/elasticsearch-search.client';
import { PostgresSearchRepository } from './infrastructure/postgres-search.repository';
import { SearchIndexingWorker } from './infrastructure/search-indexing.worker';
import { SearchRedisLifecycle } from './infrastructure/search-redis.lifecycle';
import { SearchController } from './presentation/search.controller';

function positiveSetting(
  config: ConfigService,
  key: string,
  defaultValue: number,
  minimum = 1,
): number {
  const parsed = Number(config.get<string>(key) ?? defaultValue);
  if (!Number.isSafeInteger(parsed) || parsed < minimum) {
    throw new Error(`${key} must be an integer of at least ${minimum}`);
  }
  return parsed;
}

@Module({
  controllers: [SearchController],
  providers: [
    SearchEventsHandler,
    SearchEventsConsumer,
    SearchIndexingWorker,
    SearchClientProxy,
    SearchService,
    SearchRedisLifecycle,
    { provide: SEARCH_CLOCK, useValue: Date.now },
    {
      provide: SEARCH_REPOSITORY,
      inject: [KNEX],
      useFactory: (knex: Knex) => new PostgresSearchRepository(knex),
    },
    {
      provide: SEARCH_REDIS,
      inject: [ConfigService, StructuredLogger],
      useFactory: async (
        config: ConfigService,
        logger: StructuredLogger,
      ): Promise<RedisClientType> => {
        const client = createClient({
          url: config.getOrThrow<string>('REDIS_URL'),
        });
        client.on('error', (error) =>
          logger.error('Search Redis connection error', error),
        );
        await client.connect();
        return client;
      },
    },
    {
      provide: SEARCH_ELASTICSEARCH,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new ElasticsearchSearchClient(
          config.getOrThrow<string>('ELASTICSEARCH_URL'),
          config.get<string>('SEARCH_ELASTICSEARCH_INDEX') ?? 'products-v1',
          positiveSetting(config, 'SEARCH_ELASTICSEARCH_TIMEOUT_MS', 1_200),
        ),
    },
    {
      provide: SEARCH_CIRCUIT_BREAKER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        failureThreshold: positiveSetting(
          config,
          'SEARCH_CIRCUIT_BREAKER_THRESHOLD',
          3,
        ),
        resetTimeoutMs: positiveSetting(
          config,
          'SEARCH_CIRCUIT_BREAKER_RESET_MS',
          10_000,
        ),
      }),
    },
    {
      provide: SEARCH_CACHE_TTL_SECONDS,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        positiveSetting(config, 'SEARCH_CACHE_TTL_SECONDS', 60),
    },
    {
      provide: SEARCH_INDEXER_POLL_MS,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        positiveSetting(config, 'SEARCH_INDEXER_POLL_MS', 1_000, 100),
    },
    {
      provide: SEARCH_INVENTORY_EVENTS_ENABLED,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        config.get<string>('SEARCH_INVENTORY_EVENTS_ENABLED') === 'true',
    },
    { provide: SEARCH_PORT, useExisting: SearchService },
  ],
  exports: [SEARCH_PORT],
})
export class SearchModule {}
