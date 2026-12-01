import type { Knex } from 'knex';

const schema = 'order';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.withSchema(schema).createTable('orders', (table) => {
    table.uuid('id').primary();
    table.string('customer_id', 255).notNullable();
    table.string('status', 16).notNullable();
    table.string('payment_method', 16).notNullable();
    table.decimal('total', 18, 2).notNullable();
    table.string('currency', 3).notNullable();
    table.timestamp('created_at', { useTz: true }).notNullable();
    table.timestamp('updated_at', { useTz: true }).notNullable();
    table.index(['customer_id', 'created_at']);
    table.check(
      "status IN ('PENDING', 'CONFIRMED', 'SHIPPING', 'DELIVERED', 'CANCELLED', 'REFUNDED')",
    );
    table.check("payment_method IN ('COD', 'VNPAY', 'MOMO')");
    table.check('total >= 0');
  });

  await knex.schema.withSchema(schema).createTable('order_items', (table) => {
    table.uuid('order_id').notNullable();
    table.string('variant_id', 255).notNullable();
    table.integer('quantity').notNullable();
    table.decimal('unit_price', 18, 2).notNullable();
    table.decimal('line_total', 18, 2).notNullable();
    table.primary(['order_id', 'variant_id']);
    table
      .foreign('order_id')
      .references('id')
      .inTable(`${schema}.orders`)
      .onDelete('CASCADE');
    table.check('quantity > 0');
    table.check('unit_price >= 0');
    table.check('line_total >= 0');
  });

  await knex.schema
    .withSchema(schema)
    .createTable('order_snapshots', (table) => {
      table.uuid('order_id').primary();
      table.jsonb('snapshot').notNullable();
      table
        .foreign('order_id')
        .references('id')
        .inTable(`${schema}.orders`)
        .onDelete('CASCADE');
    });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema(schema).dropTableIfExists('order_snapshots');
  await knex.schema.withSchema(schema).dropTableIfExists('order_items');
  await knex.schema.withSchema(schema).dropTableIfExists('orders');
}
