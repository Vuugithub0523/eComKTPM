import type { AuthTokens } from '../auth-result';
import type { SecureTokenGenerator } from '../ports/secure-token-generator';
import type { RefreshTokenRepository } from '../ports/refresh-token.repository';
import type { TokenIssuer } from '../ports/token-issuer';
import type { Clock } from '../ports/clock';
import {
  RefreshToken,
  type RefreshTokenSnapshot,
} from '../../domain/refresh-token';
import { permissionsFor } from '../../domain/role';
import type { User } from '../../domain/user';

/**
 * Issues an access/refresh token pair and persists the refresh token in the
 * caller's transaction. Reused by login (new family) and refresh (rotate the
 * existing family).
 */
export class SessionIssuer<TTransaction> {
  constructor(
    private readonly tokenIssuer: TokenIssuer,
    private readonly tokenGenerator: SecureTokenGenerator,
    private readonly refreshTokens: RefreshTokenRepository<TTransaction>,
    private readonly refreshTtlMs: number,
    private readonly clock: Clock,
    private readonly createId: () => string,
  ) {}

  async issue(
    user: User,
    familyId: string,
    transaction: TTransaction,
  ): Promise<AuthTokens> {
    const roles = [user.roleName];
    const permissions = permissionsFor(roles);
    const access = await this.tokenIssuer.issue({
      userId: user.id,
      roles,
      permissions,
    });

    const now = this.clock.now();
    const refreshToken = this.tokenGenerator.generate();
    const token = RefreshToken.issue({
      id: this.createId(),
      userId: user.id,
      familyId,
      tokenHash: this.tokenGenerator.hash(refreshToken),
      accessJti: access.jti,
      accessExpiresAt: access.expiresAt,
      now,
      expiresAt: new Date(now.getTime() + this.refreshTtlMs),
    });
    await this.refreshTokens.save(token, transaction);

    return {
      accessToken: access.token,
      refreshToken,
      expiresIn: access.expiresIn,
      user: {
        id: user.id,
        email: user.email.value,
        roles,
        permissions,
      },
    };
  }
}

/**
 * Writes each access token in a revoked family into the revocation store so
 * that a database leak or a rotated token cannot be replayed.
 */
export async function revokeAccessTokens<TTransaction>(
  snapshots: readonly RefreshTokenSnapshot[],
  revokedTokens: {
    revoke(
      tokenId: string,
      expiresAt: Date,
      transaction: TTransaction,
    ): Promise<void>;
  },
  transaction: TTransaction,
): Promise<void> {
  for (const snapshot of snapshots) {
    await revokedTokens.revoke(
      snapshot.accessJti,
      new Date(snapshot.accessExpiresAt),
      transaction,
    );
  }
}
