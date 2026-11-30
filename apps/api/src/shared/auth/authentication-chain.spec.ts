import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthenticationChain } from './authentication-chain';
import type { JwtClaims } from './authentication-context';
import { JwtAuthenticationHandler } from './jwt-authentication.handler';
import { PermissionHandler } from './permission.handler';
import { TokenRevocationHandler } from './token-revocation.handler';
import type { TokenRevocationStore } from './token-revocation.store';

describe('AuthenticationChain', () => {
  const claims: JwtClaims = {
    sub: 'member-1',
    jti: 'token-1',
    permissions: ['catalog:read'],
  };

  function createChain(revoked = false): AuthenticationChain {
    const jwt = new JwtAuthenticationHandler({
      verifyAsync: jest.fn().mockResolvedValue(claims),
    } as unknown as JwtService);
    const revocations: TokenRevocationStore = {
      isRevoked: jest.fn().mockResolvedValue(revoked),
    };
    const revocationHandler = new TokenRevocationHandler(revocations);
    const permissionHandler = new PermissionHandler();
    jwt.setNext(revocationHandler);
    revocationHandler.setNext(permissionHandler);
    return new AuthenticationChain(jwt);
  }

  it('verifies a token, checks revocation, then authorizes required permissions', async () => {
    await expect(
      createChain().authenticate('signed-token', ['catalog:read']),
    ).resolves.toEqual(claims);
  });

  it('rejects revoked tokens before permission evaluation', async () => {
    await expect(
      createChain(true).authenticate('signed-token', ['catalog:read']),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects tokens missing a required permission', async () => {
    await expect(
      createChain().authenticate('signed-token', ['order:write']),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
