import type { Knex } from 'knex';
import {
  createMessagingTables,
  dropMessagingTables,
} from '../../../../shared/migrations/create-messaging-tables';

const schema = 'inventory';

export async function up(knex: Knex): Promise<void> {
  await createMessagingTables(knex, schema);
}

export async function down(knex: Knex): Promise<void> {
  await dropMessagingTables(knex, schema);
}
