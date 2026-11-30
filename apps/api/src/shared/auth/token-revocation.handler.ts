import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { AuthenticationContext } from './authentication-context';
import { AbstractAuthenticationHandler } from './authentication-handler';
import {
  TOKEN_REVOCATION_STORE,
  type TokenRevocationStore,
} from './token-revocation.store';

@Injectable()
export class TokenRevocationHandler extends AbstractAuthenticationHandler {
  constructor(
    @Inject(TOKEN_REVOCATION_STORE)
    private readonly revocations: TokenRevocationStore,
  ) {
    super();
  }

  async handle(context: AuthenticationContext): Promise<void> {
    const tokenId = context.claims?.jti;
    if (!tokenId || (await this.revocations.isRevoked(tokenId))) {
      throw new UnauthorizedException('Bearer token has been revoked');
    }
    await this.continue(context);
  }
}
