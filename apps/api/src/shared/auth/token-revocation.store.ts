export interface TokenRevocationStore {
  isRevoked(tokenId: string): Promise<boolean>;
}

export const TOKEN_REVOCATION_STORE = Symbol('TOKEN_REVOCATION_STORE');
