import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.withSchema('payment').createTable('payments', (table) => {
    table.uuid('id').primary();
    table.string('order_id', 255).notNullable().index();
    table.string('user_id', 255).notNullable();
    table.string('method', 16).notNullable();
    table.decimal('amount', 18, 2).notNullable();
    table.string('currency', 3).notNullable();
    table.string('status', 24).notNullable();
    table.string('gateway_transaction_id', 255).nullable().unique();
    table.string('gateway_transaction_date', 14).nullable();
    table.string('failure_code', 64).nullable();
    table.decimal('refunded_amount', 18, 2).notNullable().defaultTo(0);
    table.timestamp('created_at', { useTz: true }).notNullable();
    table.timestamp('updated_at', { useTz: true }).notNullable();
    table.check("method IN ('COD', 'VNPAY', 'MOMO')");
    table.check(
      "status IN ('PENDING', 'SUCCEEDED', 'FAILED', 'PARTIALLY_REFUNDED', 'REFUNDED')",
    );
    table.check(
      'amount >= 0 AND refunded_amount >= 0 AND refunded_amount <= amount',
    );
  });

  await knex.schema.withSchema('payment').createTable('refunds', (table) => {
    table.uuid('id').primary();
    table.uuid('payment_id').notNullable();
    table.decimal('amount', 18, 2).notNullable();
    table.string('reason', 255).notNullable();
    table.string('status', 16).notNullable();
    table
      .timestamp('created_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.index(['payment_id', 'created_at']);
    table.check('amount > 0');
    table.check("status IN ('SUCCEEDED', 'FAILED')");
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema('payment').dropTableIfExists('refunds');
  await knex.schema.withSchema('payment').dropTableIfExists('payments');
}
