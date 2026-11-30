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
      claims = await this.jwt.verifyAsync<JwtClaims>(context.token);
    } catch {
      throw new UnauthorizedException('Invalid or expired bearer token');
    }

    if (
      typeof claims.sub !== 'string' ||
      claims.sub.length === 0 ||
      typeof claims.jti !== 'string' ||
      claims.jti.length === 0 ||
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
