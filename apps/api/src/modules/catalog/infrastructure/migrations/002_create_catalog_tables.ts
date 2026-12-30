import type { Knex } from 'knex';

const schema = 'catalog';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.withSchema(schema).createTable('categories', (table) => {
    table.string('id', 120).primary();
    table.string('parent_id', 120).nullable();
    table.string('slug', 180).notNullable().unique();
    table.string('name', 240).notNullable();
    table.integer('sort_order').notNullable().defaultTo(0);
    table
      .foreign('parent_id')
      .references('id')
      .inTable(`${schema}.categories`)
      .onDelete('RESTRICT');
    table.index(['parent_id', 'sort_order']);
  });

  await knex.schema.withSchema(schema).createTable('products', (table) => {
    table.string('id', 120).primary();
    table.string('sku', 120).notNullable().unique();
    table.string('slug', 180).notNullable().unique();
    table.string('name', 240).notNullable();
    table.text('description').notNullable().defaultTo('');
    table.string('kind', 16).notNullable();
    table.string('status', 16).notNullable();
    table.string('category_id', 120).notNullable();
    table.string('brand', 160).nullable();
    table.integer('version').notNullable();
    table.timestamp('created_at', { useTz: true }).notNullable();
    table.timestamp('updated_at', { useTz: true }).notNullable();
    table
      .foreign('category_id')
      .references('id')
      .inTable(`${schema}.categories`)
      .onDelete('RESTRICT');
    table.check("kind IN ('SIMPLE', 'BUNDLE')");
    table.check("status IN ('DRAFT', 'ACTIVE', 'ARCHIVED')");
    table.check('version > 0');
    table.index(['category_id', 'status']);
    table.index(['updated_at', 'id']);
  });

  await knex.schema.withSchema(schema).createTable('variants', (table) => {
    table.string('id', 120).primary();
    table.string('product_id', 120).notNullable();
    table.string('sku', 120).notNullable().unique();
    table.string('color', 120).nullable();
    table.string('size', 120).nullable();
    table.decimal('list_price', 18, 2).notNullable();
    table.string('currency', 3).notNullable();
    table
      .foreign('product_id')
      .references('id')
      .inTable(`${schema}.products`)
      .onDelete('CASCADE');
    table.check('list_price >= 0');
    table.index(['product_id']);
  });

  await knex.schema
    .withSchema(schema)
    .createTable('bundle_components', (table) => {
      table.string('bundle_product_id', 120).notNullable();
      table.string('variant_id', 120).notNullable();
      table.integer('quantity').notNullable();
      table.primary(['bundle_product_id', 'variant_id']);
      table
        .foreign('bundle_product_id')
        .references('id')
        .inTable(`${schema}.products`)
        .onDelete('CASCADE');
      table
        .foreign('variant_id')
        .references('id')
        .inTable(`${schema}.variants`)
        .onDelete('RESTRICT');
      table.check('quantity > 0');
    });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema(schema).dropTableIfExists('bundle_components');
  await knex.schema.withSchema(schema).dropTableIfExists('variants');
  await knex.schema.withSchema(schema).dropTableIfExists('products');
  await knex.schema.withSchema(schema).dropTableIfExists('categories');
}
