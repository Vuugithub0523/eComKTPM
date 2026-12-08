import type { Knex } from 'knex';
import type { RefreshTokenRepository } from '../application/ports/refresh-token.repository';
import {
  RefreshToken,
  type RefreshTokenSnapshot,
  type RefreshTokenStatus,
} from '../domain/refresh-token';

type RefreshTokenRow = {
  id: string;
  user_id: string;
  family_id: string;
  token_hash: string;
  status: RefreshTokenStatus;
  access_jti: string;
  access_expires_at: Date | string;
  created_at: Date | string;
  last_used_at: Date | string;
  expires_at: Date | string;
  revoked_at: Date | string | null;
  revoked_reason: string | null;
};

function toIso(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

export class KnexRefreshTokenRepository implements RefreshTokenRepository<Knex.Transaction> {
  constructor(private readonly knex: Knex) {}

  async save(
    token: RefreshToken,
    transaction: Knex.Transaction,
  ): Promise<void> {
    const snapshot = token.snapshot;
    await transaction
      .withSchema('identity')
      .table('refresh_tokens')
      .insert({
        id: snapshot.id,
        user_id: snapshot.userId,
        family_id: snapshot.familyId,
        token_hash: snapshot.tokenHash,
        status: snapshot.status,
        access_jti: snapshot.accessJti,
        access_expires_at: snapshot.accessExpiresAt,
        created_at: snapshot.createdAt,
        last_used_at: snapshot.lastUsedAt,
        expires_at: snapshot.expiresAt,
        revoked_at: snapshot.revokedAt ?? null,
        revoked_reason: snapshot.revokedReason ?? null,
      })
      .onConflict('id')
      .merge({
        status: snapshot.status,
        last_used_at: snapshot.lastUsedAt,
        revoked_at: snapshot.revokedAt ?? null,
        revoked_reason: snapshot.revokedReason ?? null,
      });
  }

  async findByHashForUpdate(
    tokenHash: string,
    transaction: Knex.Transaction,
  ): Promise<RefreshToken | undefined> {
    const row = await transaction
      .withSchema('identity')
      .table<RefreshTokenRow>('refresh_tokens')
      .where('token_hash', tokenHash)
      .forUpdate()
      .first();
    return row ? RefreshToken.rehydrate(this.toSnapshot(row)) : undefined;
  }

  async revokeFamily(
    familyId: string,
    reason: string,
    now: Date,
    transaction: Knex.Transaction,
  ): Promise<readonly RefreshTokenSnapshot[]> {
    const rows = await transaction
      .withSchema('identity')
      .table<RefreshTokenRow>('refresh_tokens')
      .where('family_id', familyId)
      .forUpdate();

    const toRevoke = rows
      .filter((row) => row.status !== 'REVOKED')
      .map((row) => row.id);

    if (toRevoke.length > 0) {
      await transaction
        .withSchema('identity')
        .table('refresh_tokens')
        .whereIn('id', toRevoke)
        .update({
          status: 'REVOKED',
          revoked_at: now,
          revoked_reason: reason,
        });
    }

    return rows.map((row) =>
      this.toSnapshot({
        ...row,
        status: 'REVOKED',
        revoked_at: now,
        revoked_reason: reason,
      }),
    );
  }

  private toSnapshot(row: RefreshTokenRow): RefreshTokenSnapshot {
    const snapshot: RefreshTokenSnapshot = {
      id: row.id,
      userId: row.user_id,
      familyId: row.family_id,
      tokenHash: row.token_hash,
      status: row.status,
      accessJti: row.access_jti,
      accessExpiresAt: toIso(row.access_expires_at),
      createdAt: toIso(row.created_at),
      lastUsedAt: toIso(row.last_used_at),
      expiresAt: toIso(row.expires_at),
      ...(row.revoked_at ? { revokedAt: toIso(row.revoked_at) } : {}),
      ...(row.revoked_reason ? { revokedReason: row.revoked_reason } : {}),
    };
    return snapshot;
  }
}
