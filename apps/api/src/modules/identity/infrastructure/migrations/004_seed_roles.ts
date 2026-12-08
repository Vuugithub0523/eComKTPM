import type { Knex } from 'knex';
import { ROLE_PERMISSIONS } from '../../domain/role';

const schema = 'identity';

export async function up(knex: Knex): Promise<void> {
  await knex
    .withSchema(schema)
    .table('roles')
    .insert([
      { name: 'CUSTOMER', permissions: [...ROLE_PERMISSIONS.CUSTOMER] },
      { name: 'ADMIN', permissions: [...ROLE_PERMISSIONS.ADMIN] },
    ])
    .onConflict('name')
    .ignore();
}

export async function down(knex: Knex): Promise<void> {
  await knex
    .withSchema(schema)
    .table('roles')
    .whereIn('name', ['CUSTOMER', 'ADMIN'])
    .delete();
}
