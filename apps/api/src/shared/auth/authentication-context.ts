export type JwtClaims = Readonly<{
  sub: string;
  jti: string;
  permissions?: readonly string[];
}>;

export type AuthenticationContext = {
  readonly token: string;
  readonly requiredPermissions: readonly string[];
  claims?: JwtClaims;
};
