import { GUARDS_METADATA } from '@nestjs/common/constants';
import { AuthenticationGuard } from '../../../shared/auth/authentication.guard';
import { ROLE_PERMISSIONS } from '../domain/role';
import { AuthController } from './auth.controller';

type HandlerName = 'register' | 'login' | 'refresh' | 'logout' | 'me';

function guardsFor(handler: HandlerName): readonly unknown[] {
  const target = AuthController.prototype[handler];
  return (Reflect.getMetadata(GUARDS_METADATA, target) as unknown[]) ?? [];
}

describe('AuthController route audit', () => {
  it('T14: guards logout and me with the authentication guard', () => {
    for (const handler of ['logout', 'me'] as const) {
      expect(guardsFor(handler)).toContain(AuthenticationGuard);
    }
  });

  it('T14: leaves register, login, and refresh public', () => {
    for (const handler of ['register', 'login', 'refresh'] as const) {
      expect(guardsFor(handler)).not.toContain(AuthenticationGuard);
    }
  });

  it('T14: admin role grants every customer permission plus administrative ones', () => {
    for (const permission of ROLE_PERMISSIONS.CUSTOMER) {
      expect(ROLE_PERMISSIONS.ADMIN).toContain(permission);
    }
    expect(ROLE_PERMISSIONS.ADMIN).toEqual(
      expect.arrayContaining([
        'catalog:write',
        'inventory:write',
        'pricing:write',
        'order:manage',
        'stats:read',
        'user:manage',
      ]),
    );
  });
});
