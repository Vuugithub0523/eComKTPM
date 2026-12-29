import type { Knex } from 'knex';

const schema = 'pricing';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.withSchema(schema).createTable('vouchers', (table) => {
    table.string('code', 64).primary();
    table.string('type', 32).notNullable();
    table.string('value_type', 16).notNullable();
    table.decimal('value', 18, 2).notNullable();
    table.decimal('min_subtotal', 18, 2).notNullable().defaultTo(0);
    table.decimal('max_discount', 18, 2).nullable();
    table.boolean('active').notNullable().defaultTo(true);
    table.timestamp('valid_from', { useTz: true }).nullable();
    table.timestamp('valid_until', { useTz: true }).nullable();
    table
      .timestamp('created_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table
      .timestamp('updated_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.check("type in ('SHIPPING', 'ORDER_DISCOUNT')");
    table.check("value_type in ('PERCENT', 'FIXED')");
    table.check('value > 0');
    table.check('min_subtotal >= 0');
    table.check('max_discount is null or max_discount > 0');
    table.check(
      'valid_until is null or valid_from is null or valid_until > valid_from',
    );
  });

  await knex.schema.withSchema(schema).createTable('member_tiers', (table) => {
    table.uuid('user_id').primary();
    table.smallint('tier').notNullable();
    table.integer('version').notNullable().defaultTo(1);
    table
      .timestamp('updated_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
    table.check('tier between 0 and 3');
    table.check('version > 0');
  });

  await knex.schema
    .withSchema(schema)
    .createTable('voucher_reservations', (table) => {
      table.uuid('id').primary();
      table.uuid('user_id').notNullable();
      table.string('voucher_code', 64).notNullable();
      table.string('voucher_type', 32).notNullable();
      table.string('status', 16).notNullable();
      table.uuid('order_id').nullable();
      table.timestamp('expires_at', { useTz: true }).notNullable();
      table
        .timestamp('created_at', { useTz: true })
        .notNullable()
        .defaultTo(knex.fn.now());
      table.index(['user_id', 'status', 'expires_at']);
      table.index(['order_id', 'status']);
      table.check("voucher_type in ('SHIPPING', 'ORDER_DISCOUNT')");
      table.check("status in ('HELD', 'LOCKED', 'RELEASED', 'EXPIRED')");
    });
  await knex.raw(
    `CREATE UNIQUE INDEX voucher_reservations_one_active_type
     ON pricing.voucher_reservations (user_id, voucher_type)
     WHERE status IN ('HELD', 'LOCKED')`,
  );

  await knex.schema
    .withSchema(schema)
    .createTable('price_event_versions', (table) => {
      table.uuid('variant_id').primary();
      table.integer('version').notNullable();
      table.decimal('price', 18, 2).notNullable();
      table.timestamp('updated_at', { useTz: true }).notNullable();
      table.check('version > 0');
      table.check('price >= 0');
    });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema
    .withSchema(schema)
    .dropTableIfExists('price_event_versions');
  await knex.schema
    .withSchema(schema)
    .dropTableIfExists('voucher_reservations');
  await knex.schema.withSchema(schema).dropTableIfExists('member_tiers');
  await knex.schema.withSchema(schema).dropTableIfExists('vouchers');
}
