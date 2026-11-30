import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { AuthenticationHandler } from './authentication-handler';
import type {
  AuthenticationContext,
  JwtClaims,
} from './authentication-context';

@Injectable()
export class AuthenticationChain {
  constructor(private readonly first: AuthenticationHandler) {}

  async authenticate(
    token: string,
    requiredPermissions: readonly string[] = [],
  ): Promise<JwtClaims> {
    const context: AuthenticationContext = { token, requiredPermissions };
    await this.first.handle(context);
    if (!context.claims) {
      throw new UnauthorizedException('Authentication did not produce claims');
    }
    return context.claims;
  }
}
