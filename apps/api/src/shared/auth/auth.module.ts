import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { KNEX } from '../database/database.module';
import { AppConfigModule } from '../config/app-config.module';
import type { Knex } from 'knex';
import { AuthenticationChain } from './authentication-chain';
import { AuthenticationGuard } from './authentication.guard';
import { JwtAuthenticationHandler } from './jwt-authentication.handler';
import { PermissionHandler } from './permission.handler';
import { PostgresTokenRevocationStore } from './postgres-token-revocation.store';
import { TokenRevocationHandler } from './token-revocation.handler';
import { TOKEN_REVOCATION_STORE } from './token-revocation.store';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [AppConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.getOrThrow<string>('JWT_SECRET');
        if (secret.length < 32) {
          throw new Error('JWT_SECRET must be at least 32 characters long');
        }
        return {
          secret,
          signOptions: { algorithm: 'HS256' as const },
        };
      },
    }),
  ],
  providers: [
    {
      provide: TOKEN_REVOCATION_STORE,
      inject: [KNEX],
      useFactory: (knex: Knex) => new PostgresTokenRevocationStore(knex),
    },
    JwtAuthenticationHandler,
    TokenRevocationHandler,
    PermissionHandler,
    {
      provide: AuthenticationChain,
      inject: [
        JwtAuthenticationHandler,
        TokenRevocationHandler,
        PermissionHandler,
      ],
      useFactory: (
        jwt: JwtAuthenticationHandler,
        revocation: TokenRevocationHandler,
        permissions: PermissionHandler,
      ) => {
        jwt.setNext(revocation);
        revocation.setNext(permissions);
        return new AuthenticationChain(jwt);
      },
    },
    AuthenticationGuard,
  ],
  exports: [AuthenticationChain, AuthenticationGuard, JwtModule],
})
export class AuthModule {}
