import type { Knex } from 'knex';

const schema = 'catalog';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.withSchema(schema).alterTable('products', (table) => {
    table.string('product_type', 16).notNullable().defaultTo('PRODUCT');
  });
  await knex.raw(
    `ALTER TABLE ?? ADD CONSTRAINT ?? CHECK (?? IN ('PRODUCT', 'BUNDLE'))`,
    [`${schema}.products`, 'products_product_type_check', 'product_type'],
  );

  await knex.schema
    .withSchema(schema)
    .createTable('bundle_components', (table) => {
      table.uuid('bundle_product_id').notNullable();
      table
        .foreign('bundle_product_id')
        .references('id')
        .inTable(`${schema}.products`)
        .onDelete('CASCADE');
      table.uuid('component_variant_id').notNullable();
      table
        .foreign('component_variant_id')
        .references('id')
        .inTable(`${schema}.variants`)
        .onDelete('RESTRICT');
      table.integer('quantity').notNullable();
      table.primary(['bundle_product_id', 'component_variant_id']);
      table.check('quantity > 0');
    });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema(schema).dropTableIfExists('bundle_components');
  await knex.schema.withSchema(schema).alterTable('products', (table) => {
    table.dropColumn('product_type');
  });
}
