import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthenticationContext } from './authentication-context';
import { JwtAuthenticationHandler } from './jwt-authentication.handler';

const secret = 'a'.repeat(32);

function createHandler(jwt: JwtService): JwtAuthenticationHandler {
  return new JwtAuthenticationHandler(jwt);
}

async function authenticate(
  handler: JwtAuthenticationHandler,
  token: string,
): Promise<AuthenticationContext> {
  const context: AuthenticationContext = { token, requiredPermissions: [] };
  await handler.handle(context);
  return context;
}

describe('JwtAuthenticationHandler', () => {
  const jwt = new JwtService({ secret });

  it('accepts a valid HS256 token and exposes its claims', async () => {
    const token = await jwt.signAsync(
      { sub: 'user-1', roles: ['CUSTOMER'], permissions: ['order:read'] },
      { jwtid: 'token-1', expiresIn: '15m' },
    );

    const context = await authenticate(createHandler(jwt), token);

    expect(context.claims).toMatchObject({
      sub: 'user-1',
      jti: 'token-1',
      roles: ['CUSTOMER'],
      permissions: ['order:read'],
    });
  });

  it('rejects a token signed with another secret', async () => {
    const other = new JwtService({ secret: 'b'.repeat(32) });
    const token = await other.signAsync(
      { sub: 'user-1' },
      { jwtid: 'token-1' },
    );

    await expect(
      authenticate(createHandler(jwt), token),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an expired token', async () => {
    const token = await jwt.signAsync(
      { sub: 'user-1' },
      { jwtid: 'token-1', expiresIn: -1 },
    );

    await expect(
      authenticate(createHandler(jwt), token),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a valid token without a jti', async () => {
    const token = await jwt.signAsync({ sub: 'user-1' });

    await expect(
      authenticate(createHandler(jwt), token),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
