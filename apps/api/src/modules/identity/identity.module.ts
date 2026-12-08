import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { KNEX } from '../../shared/database/database.module';
import { LoginHandler } from './application/commands/login.handler';
import { LogoutHandler } from './application/commands/logout.handler';
import { RefreshTokenHandler } from './application/commands/refresh-token.handler';
import { RegisterUserHandler } from './application/commands/register-user.handler';
import { GetCurrentUserHandler } from './application/queries/get-current-user.handler';
import { SessionIssuer } from './application/services/session-issuer';
import { AdminBootstrap } from './infrastructure/admin-bootstrap';
import { KnexIdentityEventOutbox } from './infrastructure/identity-event-outbox';
import { KnexIdentityUnitOfWork } from './infrastructure/knex-identity-unit-of-work';
import { KnexRefreshTokenRepository } from './infrastructure/knex-refresh-token.repository';
import { KnexRevokedTokenWriter } from './infrastructure/knex-revoked-token.writer';
import { KnexUserRepository } from './infrastructure/knex-user.repository';
import { JwtTokenIssuer } from './infrastructure/jwt-token-issuer';
import { ScryptPasswordHasher } from './infrastructure/scrypt-password-hasher';
import { CryptoTokenGenerator } from './infrastructure/secure-token-generator';
import { SystemClock } from './infrastructure/system-clock';
import { AuthController } from './presentation/auth.controller';
import {
  CLOCK,
  IDENTITY_EVENT_OUTBOX,
  IDENTITY_UNIT_OF_WORK,
  ID_GENERATOR,
  PASSWORD_HASHER,
  REFRESH_TOKEN_REPOSITORY,
  REFRESH_TOKEN_TTL_MS,
  REVOKED_TOKEN_WRITER,
  SECURE_TOKEN_GENERATOR,
  SESSION_ISSUER,
  TOKEN_ISSUER,
  USER_REPOSITORY,
} from './identity.tokens';

@Module({
  imports: [CqrsModule],
  controllers: [AuthController],
  providers: [
    { provide: CLOCK, useClass: SystemClock },
    { provide: ID_GENERATOR, useValue: randomUUID },
    { provide: PASSWORD_HASHER, useClass: ScryptPasswordHasher },
    { provide: SECURE_TOKEN_GENERATOR, useClass: CryptoTokenGenerator },
    {
      provide: USER_REPOSITORY,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexUserRepository(knex),
    },
    {
      provide: REFRESH_TOKEN_REPOSITORY,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexRefreshTokenRepository(knex),
    },
    {
      provide: IDENTITY_UNIT_OF_WORK,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexIdentityUnitOfWork(knex),
    },
    {
      provide: IDENTITY_EVENT_OUTBOX,
      useFactory: () => new KnexIdentityEventOutbox(),
    },
    {
      provide: REVOKED_TOKEN_WRITER,
      useFactory: () => new KnexRevokedTokenWriter(),
    },
    {
      provide: REFRESH_TOKEN_TTL_MS,
      inject: [ConfigService],
      useFactory: (config: ConfigService): number =>
        Number(config.get<string>('JWT_REFRESH_TTL_DAYS') ?? 7) *
        24 *
        60 *
        60 *
        1000,
    },
    { provide: TOKEN_ISSUER, useClass: JwtTokenIssuer },
    {
      provide: SESSION_ISSUER,
      inject: [
        TOKEN_ISSUER,
        SECURE_TOKEN_GENERATOR,
        REFRESH_TOKEN_REPOSITORY,
        REFRESH_TOKEN_TTL_MS,
        CLOCK,
        ID_GENERATOR,
      ],
      useFactory: (
        tokenIssuer: JwtTokenIssuer,
        tokenGenerator: CryptoTokenGenerator,
        refreshTokens: KnexRefreshTokenRepository,
        refreshTtlMs: number,
        clock: SystemClock,
        createId: () => string,
      ) =>
        new SessionIssuer(
          tokenIssuer,
          tokenGenerator,
          refreshTokens,
          refreshTtlMs,
          clock,
          createId,
        ),
    },
    RegisterUserHandler,
    LoginHandler,
    RefreshTokenHandler,
    LogoutHandler,
    GetCurrentUserHandler,
    AdminBootstrap,
  ],
  exports: [USER_REPOSITORY],
})
export class IdentityModule {}
