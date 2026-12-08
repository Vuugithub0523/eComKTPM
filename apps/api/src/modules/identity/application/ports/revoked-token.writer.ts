export interface RevokedTokenWriter<TTransaction> {
  revoke(
    tokenId: string,
    expiresAt: Date,
    transaction: TTransaction,
  ): Promise<void>;
}
