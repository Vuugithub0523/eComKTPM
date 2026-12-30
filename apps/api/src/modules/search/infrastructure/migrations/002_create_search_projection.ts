import type { Knex } from 'knex';

const schema = 'search';

export async function up(knex: Knex): Promise<void> {
  await knex.schema
    .withSchema(schema)
    .createTable('product_documents', (table) => {
      table.string('product_id', 120).primary();
      table.integer('version').notNullable();
      table.integer('indexed_version').notNullable().defaultTo(0);
      table.string('status', 16).notNullable();
      table.string('name', 240).notNullable();
      table.string('slug', 180).notNullable();
      table.text('description').notNullable();
      table.string('brand', 160).nullable();
      table.string('category_id', 120).notNullable();
      table.specificType('category_path', 'text[]').notNullable();
      table.decimal('min_price', 18, 2).notNullable();
      table.decimal('max_price', 18, 2).notNullable();
      table.jsonb('document').notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
      table.check("status IN ('ACTIVE', 'DRAFT', 'ARCHIVED')");
      table.check('version > 0 AND indexed_version >= 0');
      table.index(['status', 'updated_at', 'product_id']);
      table.index(['category_path']);
    });
  await knex.raw(
    'CREATE INDEX search_product_category_path_gin ON search.product_documents USING GIN (category_path)',
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema(schema).dropTableIfExists('product_documents');
}
