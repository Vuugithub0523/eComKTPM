import {
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import type { AuthenticationChain } from './authentication-chain';
import type { JwtClaims } from './authentication-context';
import { AuthenticationGuard } from './authentication.guard';

const claims: JwtClaims = {
  sub: 'user-1',
  jti: 'jti-1',
  permissions: ['catalog:read'],
};

type FakeRequest = {
  headers: Record<string, string | undefined>;
  user?: JwtClaims;
};

function createContext(request: FakeRequest): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
}

function createGuard(options: {
  requiredPermissions?: readonly string[];
  authenticate?: jest.Mock;
}) {
  const reflector = {
    getAllAndOverride: jest
      .fn()
      .mockReturnValue(options.requiredPermissions ?? []),
  } as unknown as Reflector;
  const authenticate =
    options.authenticate ?? jest.fn().mockResolvedValue(claims);
  const chain = { authenticate } as unknown as AuthenticationChain;
  return {
    guard: new AuthenticationGuard(reflector, chain),
    authenticate,
    reflector,
  };
}

describe('AuthenticationGuard', () => {
  it('T13: rejects a request without a Bearer token', async () => {
    const { guard, authenticate } = createGuard({});
    const request: FakeRequest = { headers: {} };

    await expect(
      guard.canActivate(createContext(request)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(authenticate).not.toHaveBeenCalled();
    expect(request.user).toBeUndefined();
  });

  it.each(['Basic abc', 'Bearer', 'bearer token'])(
    'rejects malformed Authorization header %p',
    async (authorization) => {
      const { guard, authenticate } = createGuard({});
      const request: FakeRequest = { headers: { authorization } };

      await expect(
        guard.canActivate(createContext(request)),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(authenticate).not.toHaveBeenCalled();
    },
  );

  it('authenticates a valid token and attaches the claims to the request', async () => {
    const { guard, authenticate } = createGuard({
      requiredPermissions: ['catalog:read'],
    });
    const request: FakeRequest = {
      headers: { authorization: 'Bearer signed-token' },
    };

    await expect(guard.canActivate(createContext(request))).resolves.toBe(true);
    expect(authenticate).toHaveBeenCalledWith('signed-token', ['catalog:read']);
    expect(request.user).toEqual(claims);
  });

  it('T12: propagates 403 when the token misses a required permission', async () => {
    const { guard } = createGuard({
      requiredPermissions: ['order:manage'],
      authenticate: jest
        .fn()
        .mockRejectedValue(
          new ForbiddenException('Missing required permission'),
        ),
    });

    await expect(
      guard.canActivate(
        createContext({ headers: { authorization: 'Bearer signed-token' } }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
