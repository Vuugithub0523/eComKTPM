import type { Knex } from 'knex';

const schema = 'pricing';

export async function up(knex: Knex): Promise<void> {
  await knex.schema
    .withSchema(schema)
    .createTable('tier_discount_rules', (table) => {
      table.smallint('tier').primary();
      table.integer('percent_basis_points').notNullable();
      table.boolean('active').notNullable().defaultTo(true);
      table.check('tier BETWEEN 0 AND 3');
      table.check('percent_basis_points BETWEEN 0 AND 10000');
    });

  await knex.schema
    .withSchema(schema)
    .createTable('voucher_entitlements', (table) => {
      table.smallint('tier').notNullable();
      table.string('category', 16).notNullable();
      table.decimal('value', 18, 2).notNullable();
      table.decimal('minimum_subtotal', 18, 2).notNullable().defaultTo(0);
      table.integer('monthly_quantity').notNullable();
      table.integer('validity_days').notNullable().defaultTo(30);
      table.boolean('active').notNullable().defaultTo(true);
      table.primary(['tier', 'category']);
      table.check('tier BETWEEN 0 AND 3');
      table.check("category IN ('SHIPPING', 'ORDER')");
      table.check(
        'value > 0 AND minimum_subtotal >= 0 AND monthly_quantity > 0 AND validity_days > 0',
      );
    });

  await knex.schema
    .withSchema(schema)
    .createTable('voucher_grants', (table) => {
      table.string('code', 64).primary();
      table.string('user_id', 255).notNullable();
      table.smallint('tier').notNullable();
      table.string('category', 16).notNullable();
      table.decimal('value', 18, 2).notNullable();
      table.decimal('minimum_subtotal', 18, 2).notNullable();
      table.string('issued_month', 7).notNullable();
      table.integer('ordinal').notNullable();
      table.string('status', 16).notNullable();
      table.timestamp('issued_at', { useTz: true }).notNullable();
      table.timestamp('expires_at', { useTz: true }).notNullable();
      table.string('reserved_order_id', 120).nullable();
      table.timestamp('used_at', { useTz: true }).nullable();
      table.unique(['user_id', 'issued_month', 'category', 'ordinal']);
      table.index(['user_id', 'status', 'expires_at']);
      table.check('tier BETWEEN 0 AND 3');
      table.check("category IN ('SHIPPING', 'ORDER')");
      table.check("status IN ('AVAILABLE', 'RESERVED', 'USED', 'EXPIRED')");
      table.check('value > 0 AND minimum_subtotal >= 0 AND ordinal > 0');
    });

  await knex.schema
    .withSchema(schema)
    .createTable('free_shipping_rules', (table) => {
      table.uuid('id').primary();
      table.string('zone', 2).notNullable();
      table.smallint('tier').notNullable();
      table.decimal('minimum_subtotal', 18, 2).notNullable();
      table.boolean('active').notNullable().defaultTo(false);
      table
        .timestamp('created_at', { useTz: true })
        .notNullable()
        .defaultTo(knex.fn.now());
      table.unique(['zone', 'tier']);
      table.check("zone IN ('Z1', 'Z2', 'Z3', 'Z4', 'Z5')");
      table.check('tier BETWEEN 0 AND 3');
      table.check('minimum_subtotal >= 0');
    });

  await knex.schema
    .withSchema(schema)
    .createTable('member_tier_projection', (table) => {
      table.string('user_id', 255).primary();
      table.smallint('tier').notNullable();
      table.decimal('cumulative_spend', 18, 2).notNullable().defaultTo(0);
      table.timestamp('changed_at', { useTz: true }).notNullable();
      table.check('tier BETWEEN 0 AND 3');
    });

  await knex.schema
    .withSchema(schema)
    .createTable('monthly_member_tiers', (table) => {
      table.string('user_id', 255).notNullable();
      table.string('issued_month', 7).notNullable();
      table.smallint('tier').notNullable();
      table.primary(['user_id', 'issued_month']);
      table.check('tier BETWEEN 0 AND 3');
    });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema
    .withSchema(schema)
    .dropTableIfExists('member_tier_projection');
  await knex.schema
    .withSchema(schema)
    .dropTableIfExists('monthly_member_tiers');
  await knex.schema.withSchema(schema).dropTableIfExists('free_shipping_rules');
  await knex.schema.withSchema(schema).dropTableIfExists('voucher_grants');
  await knex.schema
    .withSchema(schema)
    .dropTableIfExists('voucher_entitlements');
  await knex.schema.withSchema(schema).dropTableIfExists('tier_discount_rules');
}
