// Public API for Identity: export ports and event contracts here.
export type { UserRegistered } from '../../shared/events/contracts';
export type { RoleName } from './domain/role';
export { ROLE_PERMISSIONS, permissionsFor } from './domain/role';
export { IdentityModule } from './identity.module';
