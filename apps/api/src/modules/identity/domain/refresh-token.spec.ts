import { RefreshToken } from './refresh-token';

const now = new Date('2026-12-08T00:00:00.000Z');

function issue() {
  return RefreshToken.issue({
    id: 'token-1',
    userId: 'user-1',
    familyId: 'family-1',
    tokenHash: 'a'.repeat(64),
    accessJti: 'access-1',
    accessExpiresAt: new Date(now.getTime() + 15 * 60 * 1000),
    now,
    expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
  });
}

describe('RefreshToken', () => {
  it('issues an active token tied to an access token', () => {
    const token = issue();
    expect(token.snapshot.status).toBe('ACTIVE');
    expect(token.snapshot.accessJti).toBe('access-1');
    expect(token.isExpired(now)).toBe(false);
  });

  it('rotates once and refuses a second rotation', () => {
    const token = issue();
    token.rotate(now);
    expect(token.snapshot.status).toBe('ROTATED');
    expect(token.snapshot.revokedReason).toBe('ROTATED');
    expect(() => token.rotate(now)).toThrow();
  });

  it('is idempotent when revoked', () => {
    const token = issue();
    token.revoke(now, 'LOGOUT');
    token.revoke(now, 'REUSE_DETECTED');
    expect(token.snapshot.status).toBe('REVOKED');
    expect(token.snapshot.revokedReason).toBe('LOGOUT');
  });

  it('detects expiry', () => {
    const token = issue();
    expect(
      token.isExpired(new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000)),
    ).toBe(true);
  });
});
