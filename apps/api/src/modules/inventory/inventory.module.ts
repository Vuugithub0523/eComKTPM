import { Module } from '@nestjs/common';
import type { Knex } from 'knex';
import { KNEX } from '../../shared/database/database.module';
import { InventoryService } from './application/inventory.service';
import { KnexInventoryRepository } from './infrastructure/inventory.repository';
import { INVENTORY_PORT } from './inventory.tokens';

@Module({
  providers: [
    {
      provide: INVENTORY_PORT,
      inject: [KNEX],
      useFactory: (knex: Knex) =>
        new InventoryService(new KnexInventoryRepository(knex)),
    },
  ],
  exports: [INVENTORY_PORT],
})
export class InventoryModule {}
