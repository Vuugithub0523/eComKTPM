import type { PasswordHasher } from '../application/ports/password-hasher';

/**
 * Fast deterministic hasher for tests that do not exercise scrypt cost.
 */
export class FakePasswordHasher implements PasswordHasher {
  async hash(password: string): Promise<string> {
    return `fake$${password}`;
  }

  async verify(password: string, passwordHash: string): Promise<boolean> {
    return passwordHash === `fake$${password}`;
  }
}
