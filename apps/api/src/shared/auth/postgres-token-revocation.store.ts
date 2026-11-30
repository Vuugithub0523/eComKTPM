import type { Knex } from 'knex';
import type { TokenRevocationStore } from './token-revocation.store';

export class PostgresTokenRevocationStore implements TokenRevocationStore {
  constructor(private readonly knex: Knex) {}

  async isRevoked(tokenId: string): Promise<boolean> {
    const row = await this.knex
      .withSchema('identity')
      .table('revoked_tokens')
      .select('token_id')
      .where({ token_id: tokenId })
      .first();
    return row !== undefined;
  }
}
