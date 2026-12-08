import { LoginCommand } from './login.command';
import {
  AccountDisabledError,
  InvalidCredentialsError,
} from '../../domain/errors';
import { AuthTestBed } from '../../testing/auth-test-bed';

describe('LoginHandler', () => {
  it('returns the same error for an unknown email and a wrong password', async () => {
    const bed = new AuthTestBed();
    await bed.seedUser({
      email: 'customer@example.com',
      password: 'password1',
    });

    await expect(
      bed.login.execute(new LoginCommand('missing@example.com', 'password1')),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);

    await expect(
      bed.login.execute(
        new LoginCommand('customer@example.com', 'wrong-password'),
      ),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it('refuses a disabled account even with the correct password', async () => {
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

  it('issues an access and refresh token for valid credentials', async () => {
    const bed = new AuthTestBed();
    const user = await bed.seedUser({
      email: 'customer@example.com',
      password: 'password1',
    });

    const result = await bed.login.execute(
      new LoginCommand('Customer@Example.com', 'password1'),
    );

    expect(result.accessToken).toContain(user.id);
    expect(result.refreshToken.length).toBeGreaterThan(20);
    expect(result.expiresIn).toBe(900);
    expect(result.user).toMatchObject({
      id: user.id,
      email: 'customer@example.com',
      roles: ['CUSTOMER'],
    });
    expect(result.user.permissions).toEqual(
      expect.arrayContaining(['order:write', 'catalog:read']),
    );
    expect(bed.refreshTokens.all).toHaveLength(1);
  });
});
