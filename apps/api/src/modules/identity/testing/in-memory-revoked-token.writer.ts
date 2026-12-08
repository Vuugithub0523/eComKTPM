import type { RevokedTokenWriter } from '../application/ports/revoked-token.writer';

export class InMemoryRevokedTokenWriter implements RevokedTokenWriter<unknown> {
  private readonly revoked = new Map<string, Date>();

  async revoke(
    tokenId: string,
    expiresAt: Date,
    _transaction: unknown,
  ): Promise<void> {
    this.revoked.set(tokenId, new Date(expiresAt));
  }

  has(tokenId: string): boolean {
    return this.revoked.has(tokenId);
  }
}
