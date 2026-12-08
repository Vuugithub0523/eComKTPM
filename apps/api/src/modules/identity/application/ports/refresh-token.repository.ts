import type {
  RefreshToken,
  RefreshTokenSnapshot,
} from '../../domain/refresh-token';

export interface RefreshTokenRepository<TTransaction> {
  save(token: RefreshToken, transaction: TTransaction): Promise<void>;
  findByHashForUpdate(
    tokenHash: string,
    transaction: TTransaction,
  ): Promise<RefreshToken | undefined>;
  revokeFamily(
    familyId: string,
    reason: string,
    now: Date,
    transaction: TTransaction,
  ): Promise<readonly RefreshTokenSnapshot[]>;
}
