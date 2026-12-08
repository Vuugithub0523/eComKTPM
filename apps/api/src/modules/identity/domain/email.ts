import { InvalidEmailError } from './errors';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;

export class Email {
  private constructor(readonly value: string) {}

  static create(raw: string): Email {
    if (typeof raw !== 'string') {
      throw new InvalidEmailError();
    }
    const value = raw.trim().toLowerCase();
    if (
      value.length === 0 ||
      value.length > MAX_EMAIL_LENGTH ||
      !EMAIL_PATTERN.test(value)
    ) {
      throw new InvalidEmailError();
    }
    return new Email(value);
  }

  equals(other: Email): boolean {
    return this.value === other.value;
  }
}
