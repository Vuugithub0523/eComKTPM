import { CommandHandler } from '@nestjs/cqrs';
import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import type { AuthTokens } from '../auth-result';
import type { Clock } from '../ports/clock';
import type { IdentityUnitOfWork } from '../ports/identity-unit-of-work';
import type { RefreshTokenRepository } from '../ports/refresh-token.repository';
import type { RevokedTokenWriter } from '../ports/revoked-token.writer';
import type { SecureTokenGenerator } from '../ports/secure-token-generator';
import type { UserRepository } from '../ports/user.repository';
import {
  RefreshTokenInvalidError,
  RefreshTokenReuseError,
} from '../../domain/errors';
import type { RefreshTokenSnapshot } from '../../domain/refresh-token';
import {
  CLOCK,
  IDENTITY_UNIT_OF_WORK,
  REFRESH_TOKEN_REPOSITORY,
  REVOKED_TOKEN_WRITER,
  SECURE_TOKEN_GENERATOR,
  SESSION_ISSUER,
  USER_REPOSITORY,
} from '../../identity.tokens';
import {
  revokeAccessTokens,
  type SessionIssuer,
} from '../services/session-issuer';
import { RefreshTokenCommand } from './refresh-token.command';

type RefreshOutcome =
  | Readonly<{ kind: 'invalid' }>
  | Readonly<{ kind: 'reuse' }>
  | Readonly<{ kind: 'ok'; tokens: AuthTokens }>;

@Injectable()
@CommandHandler(RefreshTokenCommand)
export class RefreshTokenHandler<TTransaction = Knex.Transaction> {
  constructor(
    @Inject(REFRESH_TOKEN_REPOSITORY)
    private readonly refreshTokens: RefreshTokenRepository<TTransaction>,
    @Inject(USER_REPOSITORY)
    private readonly users: UserRepository<TTransaction>,
    @Inject(IDENTITY_UNIT_OF_WORK)
    private readonly unitOfWork: IdentityUnitOfWork<TTransaction>,
    @Inject(REVOKED_TOKEN_WRITER)
    private readonly revokedTokens: RevokedTokenWriter<TTransaction>,
    @Inject(SESSION_ISSUER)
    private readonly sessions: SessionIssuer<TTransaction>,
    @Inject(SECURE_TOKEN_GENERATOR)
    private readonly tokenGenerator: SecureTokenGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: RefreshTokenCommand): Promise<AuthTokens> {
    const now = this.clock.now();
    const tokenHash = this.tokenGenerator.hash(command.refreshToken);

    const outcome = await this.unitOfWork.execute<RefreshOutcome>(
      async (transaction) => {
        const existing = await this.refreshTokens.findByHashForUpdate(
          tokenHash,
          transaction,
        );
        if (!existing) {
          return { kind: 'invalid' };
        }

        const snapshot = existing.snapshot;
        if (snapshot.status === 'ROTATED') {
          const family = await this.revokeFamily(
            snapshot.familyId,
            'REUSE_DETECTED',
            now,
            transaction,
          );
          await revokeAccessTokens(family, this.revokedTokens, transaction);
          return { kind: 'reuse' };
        }

        if (snapshot.status !== 'ACTIVE' || existing.isExpired(now)) {
          return { kind: 'invalid' };
        }

        const user = await this.users.findById(snapshot.userId, transaction);
        if (!user || !user.isActive) {
          const family = await this.revokeFamily(
            snapshot.familyId,
            'ACCOUNT_DISABLED',
            now,
            transaction,
          );
          await revokeAccessTokens(family, this.revokedTokens, transaction);
          return { kind: 'invalid' };
        }

        existing.rotate(now);
        await this.refreshTokens.save(existing, transaction);
        const tokens = await this.sessions.issue(
          user,
          snapshot.familyId,
          transaction,
        );
        return { kind: 'ok', tokens };
      },
    );

    if (outcome.kind === 'reuse') {
      throw new RefreshTokenReuseError();
    }
    if (outcome.kind === 'invalid') {
      throw new RefreshTokenInvalidError();
    }
    return outcome.tokens;
  }

  private revokeFamily(
    familyId: string,
    reason: string,
    now: Date,
    transaction: TTransaction,
  ): Promise<readonly RefreshTokenSnapshot[]> {
    return this.refreshTokens.revokeFamily(familyId, reason, now, transaction);
  }
}
