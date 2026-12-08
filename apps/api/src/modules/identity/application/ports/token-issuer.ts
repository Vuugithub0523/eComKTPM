import type { RoleName } from '../../domain/role';

export type IssuedAccessToken = Readonly<{
  token: string;
  jti: string;
  expiresIn: number;
  expiresAt: Date;
}>;

export interface TokenIssuer {
  issue(input: {
    userId: string;
    roles: readonly RoleName[];
    permissions: readonly string[];
  }): Promise<IssuedAccessToken>;
}
