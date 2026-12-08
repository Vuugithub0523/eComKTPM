import type {
  RefreshToken,
  RefreshTokenSnapshot,
} from '../domain/refresh-token';
import type { RefreshTokenRepository } from '../application/ports/refresh-token.repository';

export class InMemoryRefreshTokenRepository implements RefreshTokenRepository<unknown> {
  private readonly tokens = new Map<string, RefreshToken>();

  async save(token: RefreshToken, _transaction: unknown): Promise<void> {
    this.tokens.set(token.snapshot.id, token);
  }

  async findByHashForUpdate(
    tokenHash: string,
    _transaction: unknown,
  ): Promise<RefreshToken | undefined> {
    return [...this.tokens.values()].find(
      (token) => token.snapshot.tokenHash === tokenHash,
    );
  }

  async revokeFamily(
    familyId: string,
    reason: string,
    now: Date,
    _transaction: unknown,
  ): Promise<readonly RefreshTokenSnapshot[]> {
    const revoked: RefreshTokenSnapshot[] = [];
    for (const token of this.tokens.values()) {
      if (token.snapshot.familyId !== familyId) {
        continue;
      }
      token.revoke(now, reason);
      revoked.push(token.snapshot);
    }
    return revoked;
  }

  get all(): readonly RefreshToken[] {
    return [...this.tokens.values()];
  }
}
