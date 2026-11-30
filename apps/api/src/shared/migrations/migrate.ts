import knexFactory from 'knex';
import { runModuleMigrations } from './run-migrations';

async function migrate(): Promise<void> {
  const connection = process.env.DATABASE_URL;
  if (!connection) {
    throw new Error('DATABASE_URL must be set to run migrations');
  }

  const knex = knexFactory({
    client: 'pg',
    connection,
  });

  try {
    await runModuleMigrations(knex);
    console.info('Module schema migrations completed');
  } finally {
    await knex.destroy();
  }
}

void migrate();
