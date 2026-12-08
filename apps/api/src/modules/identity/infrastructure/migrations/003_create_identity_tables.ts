import type { Knex } from 'knex';

const schema = 'identity';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.withSchema(schema).createTable('roles', (table) => {
    table.string('name', 32).primary();
    table.specificType('permissions', 'text[]').notNullable();
    table
      .timestamp('created_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());
  });

  await knex.schema.withSchema(schema).createTable('users', (table) => {
    table.uuid('id').primary();
    table.string('email', 254).notNullable().unique();
    table.text('password_hash').notNullable();
    table.string('role_name', 32).notNullable();
    table.string('status', 16).notNullable();
    table.timestamp('created_at', { useTz: true }).notNullable();
    table.timestamp('updated_at', { useTz: true }).notNullable();
    table.foreign('role_name').references('name').inTable(`${schema}.roles`);
    table.check('email = lower(email)');
    table.check("status IN ('ACTIVE', 'DISABLED')");
  });

  await knex.schema
    .withSchema(schema)
    .createTable('refresh_tokens', (table) => {
      table.uuid('id').primary();
      table
        .uuid('user_id')
        .notNullable()
        .references('id')
        .inTable(`${schema}.users`)
        .onDelete('CASCADE');
      table.uuid('family_id').notNullable();
      table.specificType('token_hash', 'char(64)').notNullable().unique();
      table.string('status', 16).notNullable();
      table.uuid('access_jti').notNullable();
      table.timestamp('access_expires_at', { useTz: true }).notNullable();
      table.timestamp('created_at', { useTz: true }).notNullable();
      table.timestamp('last_used_at', { useTz: true }).notNullable();
      table.timestamp('expires_at', { useTz: true }).notNullable();
      table.timestamp('revoked_at', { useTz: true }).nullable();
      table.string('revoked_reason', 32).nullable();
      table.index(['family_id']);
      table.index(['user_id', 'status']);
      table.index('expires_at');
      table.check("status IN ('ACTIVE', 'ROTATED', 'REVOKED')");
    });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.withSchema(schema).dropTableIfExists('refresh_tokens');
  await knex.schema.withSchema(schema).dropTableIfExists('users');
  await knex.schema.withSchema(schema).dropTableIfExists('roles');
}
