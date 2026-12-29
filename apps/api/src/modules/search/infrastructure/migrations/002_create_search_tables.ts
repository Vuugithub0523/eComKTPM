import type { Knex } from 'knex';

const schema = 'search';

export async function up(knex: Knex): Promise<void> {
  await knex.schema
    .withSchema(schema)
    .createTable('product_documents', (table) => {
      table.uuid('product_id').primary();
      table.integer('source_version').notNullable();
      table.integer('version').notNullable().defaultTo(1);
      table.integer('indexed_version').notNullable().defaultTo(0);
      table.boolean('is_active').notNullable().defaultTo(true);
      table.string('name', 240).notNullable();
      table.string('category', 160).notNullable();
      table.string('brand', 160).notNullable();
      table.text('main_image').nullable();
      table.decimal('min_price', 18, 2).notNullable();
      table.decimal('max_price', 18, 2).notNullable();
      table
        .specificType('color_facets', 'text[]')
        .notNullable()
        .defaultTo('{}');
      table.specificType('size_facets', 'text[]').notNullable().defaultTo('{}');
      table.jsonb('variants').notNullable();
      table
        .timestamp('updated_at', { useTz: true })
        .notNullable()
        .defaultTo(knex.fn.now());
      table.check('source_version > 0');
      table.check('version > 0');
      table.check('indexed_version >= 0');
      table.check('min_price >= 0 and max_price >= min_price');
      table.index(['category', 'brand']);
      table.index(['min_price', 'product_id']);
      table.index(['name', 'product_id']);
    });
  await knex.raw(
    'CREATE INDEX product_documents_colors_gin ON search.product_documents USING GIN (color_facets)',
  );
  await knex.raw(
    'CREATE INDEX product_documents_sizes_gin ON search.product_documents USING GIN (size_facets)',
  );
  await knex.raw(
    `CREATE INDEX product_documents_search_vector_gin
     ON search.product_documents
     USING GIN (to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(brand, '') || ' ' || coalesce(category, '')))`,
  );

  await knex.schema
    .withSchema(schema)
    .createTable('variant_inventory', (table) => {
      table.uuid('variant_id').primary();
      table.integer('version').notNullable();
      table.integer('available_quantity').notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
      table.check('version > 0');
      table.check('available_quantity >= 0');
    });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema(schema).dropTableIfExists('variant_inventory');
  await knex.schema.withSchema(schema).dropTableIfExists('product_documents');
}
