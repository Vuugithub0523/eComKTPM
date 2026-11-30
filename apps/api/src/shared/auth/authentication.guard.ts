import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { JwtClaims } from './authentication-context';
import { AuthenticationChain } from './authentication-chain';
import { REQUIRED_PERMISSIONS } from './require-permissions.decorator';

type AuthenticatedRequest = Request & { user?: JwtClaims };

@Injectable()
export class AuthenticationGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authentication: AuthenticationChain,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const match =
      typeof authorization === 'string'
        ? /^Bearer ([^\s]+)$/.exec(authorization)
        : null;
    if (!match?.[1]) {
      throw new UnauthorizedException('Bearer token is required');
    }

    const requiredPermissions =
      this.reflector.getAllAndOverride<readonly string[]>(
        REQUIRED_PERMISSIONS,
        [context.getHandler(), context.getClass()],
      ) ?? [];
    request.user = await this.authentication.authenticate(
      match[1],
      requiredPermissions,
    );
    return true;
  }
}
