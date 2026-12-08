export type JwtClaims = Readonly<{
  sub: string;
  jti: string;
  roles?: readonly string[];
  permissions?: readonly string[];
  iat?: number;
  exp?: number;
}>;

export type AuthenticationContext = {
  readonly token: string;
  readonly requiredPermissions: readonly string[];
  claims?: JwtClaims;
};
