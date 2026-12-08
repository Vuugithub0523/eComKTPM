import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type {
  AuthenticationContext,
  JwtClaims,
} from './authentication-context';
import { AbstractAuthenticationHandler } from './authentication-handler';

@Injectable()
export class JwtAuthenticationHandler extends AbstractAuthenticationHandler {
  constructor(private readonly jwt: JwtService) {
    super();
  }

  async handle(context: AuthenticationContext): Promise<void> {
    let claims: JwtClaims;
    try {
      claims = await this.jwt.verifyAsync<JwtClaims>(context.token, {
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired bearer token');
    }

    if (
      typeof claims.sub !== 'string' ||
      claims.sub.length === 0 ||
      typeof claims.jti !== 'string' ||
      claims.jti.length === 0 ||
      (claims.roles !== undefined &&
        (!Array.isArray(claims.roles) ||
          !claims.roles.every((role) => typeof role === 'string'))) ||
      (claims.permissions !== undefined &&
        (!Array.isArray(claims.permissions) ||
          !claims.permissions.every(
            (permission) => typeof permission === 'string',
          )))
    ) {
      throw new UnauthorizedException('Bearer token has invalid claims');
    }

    context.claims = claims;
    await this.continue(context);
  }
}
