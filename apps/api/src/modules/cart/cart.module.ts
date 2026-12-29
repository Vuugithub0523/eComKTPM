import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { createClient } from 'redis';
import type { RedisClientType } from 'redis';
import { StructuredLogger } from '../../shared/logger/structured-logger';
import { CatalogModule, CATALOG_PORT, type CatalogPort } from '../catalog';
import {
  AddCartItemHandler,
  ClearCartHandler,
  GetCartHandler,
  MergeGuestCartHandler,
  RemoveCartItemHandler,
  SetCartItemQuantityHandler,
} from './application/cart.handlers';
import { CartService } from './application/cart.service';
import {
  CART_CATALOG,
  CART_PORT,
  CART_REDIS,
  CART_REPOSITORY,
  CART_TTL_SECONDS,
} from './application/cart.tokens';
import { CartRedisLifecycle } from './infrastructure/cart-redis-lifecycle';
import { RedisCartRepository } from './infrastructure/redis-cart.repository';
import { CartController } from './presentation/cart.controller';

const handlers = [
  AddCartItemHandler,
  SetCartItemQuantityHandler,
  RemoveCartItemHandler,
  ClearCartHandler,
  MergeGuestCartHandler,
  GetCartHandler,
];

function ttlSeconds(config: ConfigService): number {
  const parsed = Number(config.get<string>('CART_TTL_SECONDS') ?? 2_592_000);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error('CART_TTL_SECONDS must be a positive safe integer');
  }
  return parsed;
}

@Module({
  imports: [CqrsModule, CatalogModule],
  controllers: [CartController],
  providers: [
    ...handlers,
    CartService,
    CartRedisLifecycle,
    {
      provide: CART_REDIS,
      inject: [ConfigService, StructuredLogger],
      useFactory: async (
        config: ConfigService,
        logger: StructuredLogger,
      ): Promise<RedisClientType> => {
        const client = createClient({
          url: config.getOrThrow<string>('REDIS_URL'),
        });
        client.on('error', (error) =>
          logger.error('Cart Redis connection error', error),
        );
        await client.connect();
        return client;
      },
    },
    {
      provide: CART_TTL_SECONDS,
      inject: [ConfigService],
      useFactory: ttlSeconds,
    },
    {
      provide: CART_REPOSITORY,
      inject: [CART_REDIS, CART_TTL_SECONDS],
      useFactory: (redis: RedisClientType, ttl: number) =>
        new RedisCartRepository(redis, ttl),
    },
    {
      provide: CART_CATALOG,
      inject: [CATALOG_PORT],
      useFactory: (catalog: CatalogPort) => catalog,
    },
    {
      provide: CART_PORT,
      inject: [CartService],
      useFactory: (cart: CartService) => cart,
    },
  ],
  exports: [CART_PORT],
})
export class CartModule {}
