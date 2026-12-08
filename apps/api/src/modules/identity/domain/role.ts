export type RoleName = 'CUSTOMER' | 'ADMIN';

export const ROLE_PERMISSIONS: Readonly<Record<RoleName, readonly string[]>> = {
  CUSTOMER: [
    'catalog:read',
    'cart:write',
    'order:read',
    'order:write',
    'payment:write',
    'profile:write',
  ],
  ADMIN: [
    'catalog:read',
    'cart:write',
    'order:read',
    'order:write',
    'payment:write',
    'profile:write',
    'catalog:write',
    'inventory:write',
    'pricing:write',
    'order:manage',
    'stats:read',
    'user:manage',
  ],
};

export function isRoleName(value: string): value is RoleName {
  return value === 'CUSTOMER' || value === 'ADMIN';
}

export function permissionsFor(roles: readonly RoleName[]): readonly string[] {
  return [...new Set(roles.flatMap((role) => ROLE_PERMISSIONS[role]))];
}
