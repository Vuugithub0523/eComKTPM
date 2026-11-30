import { resolve } from 'node:path';
import type { Knex } from 'knex';
import { MODULE_SCHEMAS } from './module-schemas';

export async function runModuleMigrations(knex: Knex): Promise<void> {
  const sourceDirectory =
    process.env.NODE_ENV === 'production' ? 'dist' : 'src';
  const migrationExtension =
    process.env.NODE_ENV === 'production' ? '.js' : '.ts';

  for (const schemaName of MODULE_SCHEMAS) {
    await knex.schema.createSchemaIfNotExists(schemaName);
    await knex.migrate.latest({
      directory: resolve(
        process.cwd(),
        sourceDirectory,
        'modules',
        schemaName,
        'infrastructure',
        'migrations',
      ),
      schemaName,
      tableName: 'knex_migrations',
      loadExtensions: [migrationExtension],
    });
  }
}
