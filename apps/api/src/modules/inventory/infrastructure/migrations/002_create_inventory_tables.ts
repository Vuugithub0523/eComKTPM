import type { Knex } from 'knex';

const schema = 'inventory';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.withSchema(schema).createTable('stock_items', (table) => {
    table.string('variant_id', 255).primary();
    table.integer('on_hand').notNullable().defaultTo(0);
    table.integer('reserved_quantity').notNullable().defaultTo(0);
    table
      .timestamp('updated_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.check('on_hand >= 0');
    table.check('reserved_quantity >= 0 AND reserved_quantity <= on_hand');
  });

  await knex.schema.withSchema(schema).createTable('reservations', (table) => {
    table.uuid('order_id').notNullable();
    table.string('variant_id', 255).notNullable();
    table.integer('quantity').notNullable();
    table.string('status', 16).notNullable();
    table
      .timestamp('created_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.timestamp('released_at', { useTz: true }).nullable();
    table.primary(['order_id', 'variant_id']);
    table
      .foreign('variant_id')
      .references('variant_id')
      .inTable(`${schema}.stock_items`);
    table.check('quantity > 0');
    table.check("status IN ('reserved', 'released')");
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema(schema).dropTableIfExists('reservations');
  await knex.schema.withSchema(schema).dropTableIfExists('stock_items');
}
