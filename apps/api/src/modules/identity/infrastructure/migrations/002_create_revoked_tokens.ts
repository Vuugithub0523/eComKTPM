import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema
    .withSchema('identity')
    .createTable('revoked_tokens', (table) => {
      table.string('token_id', 512).primary();
      table.timestamp('expires_at', { useTz: true }).notNullable();
      table
        .timestamp('revoked_at', { useTz: true })
        .notNullable()
        .defaultTo(knex.fn.now());
      table.index('expires_at');
    });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema('identity').dropTableIfExists('revoked_tokens');
}
