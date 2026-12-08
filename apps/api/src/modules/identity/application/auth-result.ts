export type AuthenticatedUser = Readonly<{
  id: string;
  email: string;
  roles: readonly string[];
  permissions: readonly string[];
}>;

export type AuthTokens = Readonly<{
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: AuthenticatedUser;
}>;
