import type { Knex } from 'knex';
import type { ModuleSchema } from './module-schemas';

export async function createMessagingTables(
  knex: Knex,
  schema: ModuleSchema,
): Promise<void> {
  await knex.schema.withSchema(schema).createTable('outbox', (table) => {
    table.uuid('event_id').primary();
    table.string('event_type', 255).notNullable();
    table.timestamp('occurred_at', { useTz: true }).notNullable();
    table.string('correlation_id', 255).notNullable();
    table.integer('version').notNullable();
    table.jsonb('payload').notNullable();
    table.integer('attempts').notNullable().defaultTo(0);
    table
      .timestamp('available_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.timestamp('locked_until', { useTz: true }).nullable();
    table.timestamp('published_at', { useTz: true }).nullable();
    table.text('last_error').nullable();
    table.index(['published_at', 'available_at', 'locked_until']);
  });

  await knex.schema
    .withSchema(schema)
    .createTable('processed_events', (table) => {
      table.uuid('event_id').primary();
      table.string('event_type', 255).notNullable();
      table
        .timestamp('processed_at', { useTz: true })
        .notNullable()
        .defaultTo(knex.fn.now());
    });
}

export async function dropMessagingTables(
  knex: Knex,
  schema: ModuleSchema,
): Promise<void> {
  await knex.schema.withSchema(schema).dropTableIfExists('processed_events');
  await knex.schema.withSchema(schema).dropTableIfExists('outbox');
}
