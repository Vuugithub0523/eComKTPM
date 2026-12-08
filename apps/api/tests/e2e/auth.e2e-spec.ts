import { AuthTestBed } from '../../src/modules/identity/testing/auth-test-bed';
import { LoginCommand } from '../../src/modules/identity/application/commands/login.command';
import { LogoutCommand } from '../../src/modules/identity/application/commands/logout.command';
import { RefreshTokenCommand } from '../../src/modules/identity/application/commands/refresh-token.command';
import { RegisterUserCommand } from '../../src/modules/identity/application/commands/register-user.command';
import { GetCurrentUserQuery } from '../../src/modules/identity/application/queries/get-current-user.query';
import {
  AccountDisabledError,
  InvalidCredentialsError,
  RefreshTokenReuseError,
} from '../../src/modules/identity/domain/errors';

const jtiFromAccessToken = (accessToken: string): string => {
  const [, jti] = accessToken.split('.');
  if (!jti) {
    throw new Error(`Unexpected access token format: ${accessToken}`);
  }
  return jti;
};

describe('Identity authentication flow', () => {
  it('T06: unknown email and wrong password produce the same error', async () => {
    const bed = new AuthTestBed();
    await bed.register.execute(
      new RegisterUserCommand('customer@example.com', 'password1'),
    );

    await expect(
      bed.login.execute(new LoginCommand('missing@example.com', 'password1')),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    await expect(
      bed.login.execute(
        new LoginCommand('customer@example.com', 'wrong-password'),
      ),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it('T07: login exposes the user profile and permissions', async () => {
    const bed = new AuthTestBed();
    const registered = await bed.register.execute(
      new RegisterUserCommand('customer@example.com', 'password1'),
    );

    const session = await bed.login.execute(
      new LoginCommand('customer@example.com', 'password1'),
    );
    const profile = await bed.currentUser.execute(
      new GetCurrentUserQuery(registered.id),
    );

    expect(profile).toMatchObject({
      id: registered.id,
      email: 'customer@example.com',
      roles: ['CUSTOMER'],
    });
    expect(profile.permissions).toEqual(
      expect.arrayContaining(['order:read', 'order:write', 'catalog:read']),
    );
    expect(session.expiresIn).toBe(900);
    expect(bed.events.map((event) => event.eventType)).toContain(
      'UserRegistered',
    );
  });

  it('T08: a valid refresh rotates the token and marks the old one ROTATED', async () => {
    const bed = new AuthTestBed();
    await bed.seedUser({
      email: 'customer@example.com',
      password: 'password1',
    });
    const session = await bed.login.execute(
      new LoginCommand('customer@example.com', 'password1'),
    );

    const rotated = await bed.refresh.execute(
      new RefreshTokenCommand(session.refreshToken),
    );

    expect(rotated.refreshToken).not.toBe(session.refreshToken);
    expect(rotated.accessToken).not.toBe(session.accessToken);
    const oldToken = await bed.refreshTokens.findByHashForUpdate(
      bed.tokenGenerator.hash(session.refreshToken),
      undefined,
    );
    expect(oldToken?.snapshot.status).toBe('ROTATED');
  });

  it('T09: reusing a rotated refresh token revokes the whole family', async () => {
    const bed = new AuthTestBed();
    await bed.seedUser({
      email: 'customer@example.com',
      password: 'password1',
    });
    const session = await bed.login.execute(
      new LoginCommand('customer@example.com', 'password1'),
    );
    const rotated = await bed.refresh.execute(
      new RefreshTokenCommand(session.refreshToken),
    );

    await expect(
      bed.refresh.execute(new RefreshTokenCommand(session.refreshToken)),
    ).rejects.toBeInstanceOf(RefreshTokenReuseError);

    const latest = await bed.refreshTokens.findByHashForUpdate(
      bed.tokenGenerator.hash(rotated.refreshToken),
      undefined,
    );
    expect(latest?.snapshot.status).toBe('REVOKED');

    expect(bed.revokedTokens.has(jtiFromAccessToken(session.accessToken))).toBe(
      true,
    );
    expect(bed.revokedTokens.has(jtiFromAccessToken(rotated.accessToken))).toBe(
      true,
    );
  });

  it('T10: logout revokes the current access token and refresh family', async () => {
    const bed = new AuthTestBed();
    const user = await bed.seedUser({
      email: 'customer@example.com',
      password: 'password1',
    });
    const session = await bed.login.execute(
      new LoginCommand('customer@example.com', 'password1'),
    );
    const jti = jtiFromAccessToken(session.accessToken);

    await bed.logout.execute(
      new LogoutCommand(
        user.id,
        jti,
        new Date(Date.now() + 15 * 60 * 1000),
        session.refreshToken,
      ),
    );

    expect(bed.revokedTokens.has(jti)).toBe(true);
    const token = await bed.refreshTokens.findByHashForUpdate(
      bed.tokenGenerator.hash(session.refreshToken),
      undefined,
    );
    expect(token?.snapshot.status).toBe('REVOKED');
  });

  it('T15: a disabled account cannot log in', async () => {
    const bed = new AuthTestBed();
    await bed.seedUser({
      email: 'customer@example.com',
      password: 'password1',
      disabled: true,
    });

    await expect(
      bed.login.execute(new LoginCommand('customer@example.com', 'password1')),
    ).rejects.toBeInstanceOf(AccountDisabledError);
  });
});
