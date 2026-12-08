import { Email } from './email';
import { User } from './user';

const now = new Date('2026-12-08T00:00:00.000Z');

function register(role: 'CUSTOMER' | 'ADMIN' = 'CUSTOMER') {
  return User.register({
    id: 'user-1',
    email: Email.create('customer@example.com'),
    passwordHash: 'scrypt$hash',
    roleName: role,
    now,
  });
}

describe('User', () => {
  it('registers an active customer', () => {
    const user = register();
    expect(user.isActive).toBe(true);
    expect(user.roleName).toBe('CUSTOMER');
    expect(user.snapshot.createdAt).toBe(now.toISOString());
  });

  it('disables a user and updates the timestamp', () => {
    const user = register();
    const later = new Date(now.getTime() + 60_000);
    user.disable(later);
    expect(user.status).toBe('DISABLED');
    expect(user.isActive).toBe(false);
    expect(user.snapshot.updatedAt).toBe(later.toISOString());
  });

  it('rehydrates the stored password hash', () => {
    const user = User.rehydrate(register('ADMIN').snapshot);
    expect(user.passwordHash).toBe('scrypt$hash');
    expect(user.roleName).toBe('ADMIN');
  });
});
