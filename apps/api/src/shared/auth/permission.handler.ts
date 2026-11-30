import { ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthenticationContext } from './authentication-context';
import { AbstractAuthenticationHandler } from './authentication-handler';

@Injectable()
export class PermissionHandler extends AbstractAuthenticationHandler {
  async handle(context: AuthenticationContext): Promise<void> {
    const granted = context.claims?.permissions ?? [];
    if (
      !context.requiredPermissions.every((permission) =>
        granted.includes(permission),
      )
    ) {
      throw new ForbiddenException('Missing required permission');
    }
    await this.continue(context);
  }
}
