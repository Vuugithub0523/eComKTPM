import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema
    .withSchema('pricing')
    .alterTable('voucher_entitlements', (table) => {
      table.string('minimum_basis', 32).nullable();
      table.check(
        "minimum_basis IS NULL OR minimum_basis IN ('GROSS_MERCHANDISE', 'DISCOUNTED_MERCHANDISE')",
      );
    });
  await knex.schema
    .withSchema('pricing')
    .alterTable('voucher_grants', (table) => {
      table.string('minimum_basis', 32).nullable();
      table.check(
        "minimum_basis IS NULL OR minimum_basis IN ('GROSS_MERCHANDISE', 'DISCOUNTED_MERCHANDISE')",
      );
    });
  await knex.schema
    .withSchema('pricing')
    .createTable('shipping_weight_surcharge_rules', (table) => {
      table.uuid('id').primary();
      table.string('zone', 2).notNullable().unique();
      table.decimal('fee_per_kg', 18, 2).notNullable();
      table.string('rounding_mode', 8).notNullable();
      table.boolean('active').notNullable().defaultTo(false);
      table
        .timestamp('updated_at', { useTz: true })
        .notNullable()
        .defaultTo(knex.fn.now());
      table.check("zone IN ('Z1', 'Z2', 'Z3', 'Z4', 'Z5')");
      table.check('fee_per_kg >= 0');
      table.check("rounding_mode IN ('EXACT', 'CEIL')");
    });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema
    .withSchema('pricing')
    .dropTableIfExists('shipping_weight_surcharge_rules');
  await knex.schema
    .withSchema('pricing')
    .alterTable('voucher_grants', (table) => {
      table.dropColumn('minimum_basis');
    });
  await knex.schema
    .withSchema('pricing')
    .alterTable('voucher_entitlements', (table) => {
      table.dropColumn('minimum_basis');
    });
}
