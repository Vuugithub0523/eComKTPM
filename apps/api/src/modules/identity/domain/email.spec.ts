import { Email } from './email';
import { InvalidEmailError } from './errors';

describe('Email', () => {
  it('trims surrounding whitespace and lowercases the address', () => {
    expect(Email.create('  Customer@Example.COM ').value).toBe(
      'customer@example.com',
    );
  });

  it.each(['', '   ', 'not-an-email', 'a@b', '@example.com', 'a@.com'])(
    'rejects %p',
    (value) => {
      expect(() => Email.create(value)).toThrow(InvalidEmailError);
    },
  );

  it('compares normalized values', () => {
    expect(Email.create('A@X.com').equals(Email.create(' a@x.COM '))).toBe(
      true,
    );
  });
});
