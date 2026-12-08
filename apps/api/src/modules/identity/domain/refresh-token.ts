export type RefreshTokenStatus = 'ACTIVE' | 'ROTATED' | 'REVOKED';

export type RefreshTokenSnapshot = Readonly<{
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  status: RefreshTokenStatus;
  accessJti: string;
  accessExpiresAt: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  revokedAt?: string;
  revokedReason?: string;
}>;

export class RefreshToken {
  private constructor(private state: RefreshTokenSnapshot) {}

  static issue(input: {
    id: string;
    userId: string;
    familyId: string;
    tokenHash: string;
    accessJti: string;
    accessExpiresAt: Date;
    now: Date;
    expiresAt: Date;
  }): RefreshToken {
    if (
      !input.id ||
      !input.userId ||
      !input.familyId ||
      !input.tokenHash ||
      !input.accessJti
    ) {
      throw new Error('Refresh token identifiers are required');
    }
    if (input.expiresAt.getTime() <= input.now.getTime()) {
      throw new Error('Refresh token expiry must be in the future');
    }
    return new RefreshToken({
      id: input.id,
      userId: input.userId,
      familyId: input.familyId,
      tokenHash: input.tokenHash,
      status: 'ACTIVE',
      accessJti: input.accessJti,
      accessExpiresAt: input.accessExpiresAt.toISOString(),
      createdAt: input.now.toISOString(),
      lastUsedAt: input.now.toISOString(),
      expiresAt: input.expiresAt.toISOString(),
    });
  }

  static rehydrate(snapshot: RefreshTokenSnapshot): RefreshToken {
    return new RefreshToken({ ...snapshot });
  }

  get snapshot(): RefreshTokenSnapshot {
    return { ...this.state };
  }

  isExpired(now: Date): boolean {
    return new Date(this.state.expiresAt).getTime() <= now.getTime();
  }

  rotate(now: Date): void {
    if (this.state.status !== 'ACTIVE') {
      throw new Error('Only an active refresh token can be rotated');
    }
    this.state = {
      ...this.state,
      status: 'ROTATED',
      lastUsedAt: now.toISOString(),
      revokedAt: now.toISOString(),
      revokedReason: 'ROTATED',
    };
  }

  revoke(now: Date, reason: string): void {
    if (this.state.status === 'REVOKED') {
      return;
    }
    this.state = {
      ...this.state,
      status: 'REVOKED',
      revokedAt: now.toISOString(),
      revokedReason: reason,
    };
  }
}
