import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema
    .withSchema('search')
    .alterTable('product_documents', (table) => {
      table.string('sku', 120).notNullable().defaultTo('');
    });
  await knex.raw(
    `UPDATE search.product_documents SET sku = COALESCE(document->>'sku', '')`,
  );
  await knex.raw(
    `ALTER TABLE search.product_documents ALTER COLUMN sku DROP DEFAULT`,
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema
    .withSchema('search')
    .alterTable('product_documents', (table) => {
      table.dropColumn('sku');
    });
}
