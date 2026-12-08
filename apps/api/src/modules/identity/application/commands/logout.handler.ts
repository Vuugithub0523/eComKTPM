import { CommandHandler } from '@nestjs/cqrs';
import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import type { Clock } from '../ports/clock';
import type { IdentityUnitOfWork } from '../ports/identity-unit-of-work';
import type { RefreshTokenRepository } from '../ports/refresh-token.repository';
import type { RevokedTokenWriter } from '../ports/revoked-token.writer';
import type { SecureTokenGenerator } from '../ports/secure-token-generator';
import {
  CLOCK,
  IDENTITY_UNIT_OF_WORK,
  REFRESH_TOKEN_REPOSITORY,
  REVOKED_TOKEN_WRITER,
  SECURE_TOKEN_GENERATOR,
} from '../../identity.tokens';
import { LogoutCommand } from './logout.command';

@Injectable()
@CommandHandler(LogoutCommand)
export class LogoutHandler<TTransaction = Knex.Transaction> {
  constructor(
    @Inject(REFRESH_TOKEN_REPOSITORY)
    private readonly refreshTokens: RefreshTokenRepository<TTransaction>,
    @Inject(REVOKED_TOKEN_WRITER)
    private readonly revokedTokens: RevokedTokenWriter<TTransaction>,
    @Inject(IDENTITY_UNIT_OF_WORK)
    private readonly unitOfWork: IdentityUnitOfWork<TTransaction>,
    @Inject(SECURE_TOKEN_GENERATOR)
    private readonly tokenGenerator: SecureTokenGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: LogoutCommand): Promise<void> {
    const now = this.clock.now();

    await this.unitOfWork.execute(async (transaction) => {
      if (command.refreshToken) {
        const token = await this.refreshTokens.findByHashForUpdate(
          this.tokenGenerator.hash(command.refreshToken),
          transaction,
        );
        if (token && token.snapshot.userId === command.userId) {
          await this.refreshTokens.revokeFamily(
            token.snapshot.familyId,
            'LOGOUT',
            now,
            transaction,
          );
        }
      }

      await this.revokedTokens.revoke(
        command.accessJti,
        command.accessExpiresAt,
        transaction,
      );
    });
  }
}
