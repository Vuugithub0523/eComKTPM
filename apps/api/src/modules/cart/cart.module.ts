import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { PricingModule } from '../pricing';
import { CartService } from './application/cart.service';
import { CART_PORT } from './cart.tokens';
import { CART_STORE } from './cart.tokens';
import { RedisCartStore } from './infrastructure/redis-cart.store';
import { CartController } from './presentation/cart.controller';

@Module({
  imports: [PricingModule],
  controllers: [CartController],
  providers: [
    {
      provide: CART_STORE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new RedisCartStore(
          new Redis(config.getOrThrow<string>('REDIS_URL'), {
            maxRetriesPerRequest: 1,
            enableReadyCheck: true,
          }),
        ),
    },
    {
      provide: CART_PORT,
      inject: [CART_STORE],
      useFactory: (store: RedisCartStore) => new CartService(store),
    },
  ],
  exports: [CART_PORT],
})
export class CartModule {}
