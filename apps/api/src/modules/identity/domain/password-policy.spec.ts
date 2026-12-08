import { WeakPasswordError } from './errors';
import { assertValidPassword } from './password-policy';

describe('password policy', () => {
  it('rejects passwords shorter than 8 characters', () => {
    expect(() => assertValidPassword('1234567')).toThrow(WeakPasswordError);
  });

  it('rejects passwords longer than 128 characters', () => {
    expect(() => assertValidPassword('a'.repeat(129))).toThrow(
      WeakPasswordError,
    );
  });

  it('accepts the boundary lengths', () => {
    expect(() => assertValidPassword('12345678')).not.toThrow();
    expect(() => assertValidPassword('a'.repeat(128))).not.toThrow();
  });
});
