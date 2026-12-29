import type { Knex } from 'knex';

const schema = 'catalog';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.withSchema(schema).createTable('categories', (table) => {
    table.uuid('id').primary();
    table.string('name', 160).notNullable();
    table.string('slug', 180).notNullable().unique();
    table.uuid('parent_id').nullable();
    table
      .foreign('parent_id')
      .references('id')
      .inTable(`${schema}.categories`)
      .onDelete('RESTRICT');
    table
      .timestamp('created_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
  });

  await knex.schema.withSchema(schema).createTable('products', (table) => {
    table.uuid('id').primary();
    table.string('name', 240).notNullable();
    table.text('description').nullable();
    table.uuid('category_id').notNullable();
    table
      .foreign('category_id')
      .references('id')
      .inTable(`${schema}.categories`)
      .onDelete('RESTRICT');
    table.string('brand', 160).notNullable();
    table.text('main_image').nullable();
    table.integer('version').notNullable().defaultTo(1);
    table.timestamp('created_at', { useTz: true }).notNullable();
    table.timestamp('updated_at', { useTz: true }).notNullable();
    table.timestamp('deleted_at', { useTz: true }).nullable();
    table.index(['category_id', 'created_at']);
    table.index(['deleted_at', 'created_at']);
    table.check('version > 0');
  });

  await knex.schema.withSchema(schema).createTable('variants', (table) => {
    table.uuid('id').primary();
    table.uuid('product_id').notNullable();
    table
      .foreign('product_id')
      .references('id')
      .inTable(`${schema}.products`)
      .onDelete('CASCADE');
    table.string('sku', 120).notNullable().unique();
    table.string('name', 160).notNullable();
    table.string('color', 80).nullable();
    table.string('size', 80).nullable();
    table.decimal('price', 18, 2).notNullable();
    table.check('price >= 0');
    table.index('product_id');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema(schema).dropTableIfExists('variants');
  await knex.schema.withSchema(schema).dropTableIfExists('products');
  await knex.schema.withSchema(schema).dropTableIfExists('categories');
}
