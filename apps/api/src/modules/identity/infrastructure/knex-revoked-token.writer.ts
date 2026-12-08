import type { Knex } from 'knex';
import type { RevokedTokenWriter } from '../application/ports/revoked-token.writer';

export class KnexRevokedTokenWriter implements RevokedTokenWriter<Knex.Transaction> {
  async revoke(
    tokenId: string,
    expiresAt: Date,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction
      .withSchema('identity')
      .table('revoked_tokens')
      .insert({
        token_id: tokenId,
        expires_at: expiresAt,
      })
      .onConflict('token_id')
      .ignore();
  }
}
