export class InvalidEmailError extends Error {
  readonly code = 'INVALID_EMAIL';

  constructor(message = 'Email is invalid') {
    super(message);
    this.name = 'InvalidEmailError';
  }
}

export class WeakPasswordError extends Error {
  readonly code = 'WEAK_PASSWORD';

  constructor(message = 'Password must contain 8 to 128 characters') {
    super(message);
    this.name = 'WeakPasswordError';
  }
}

export class EmailAlreadyRegisteredError extends Error {
  readonly code = 'EMAIL_ALREADY_REGISTERED';

  constructor(readonly email: string) {
    super('An account with this email already exists');
    this.name = 'EmailAlreadyRegisteredError';
  }
}

export class InvalidCredentialsError extends Error {
  readonly code = 'INVALID_CREDENTIALS';

  constructor() {
    super('Invalid credentials');
    this.name = 'InvalidCredentialsError';
  }
}

export class AccountDisabledError extends Error {
  readonly code = 'ACCOUNT_DISABLED';

  constructor() {
    super('Invalid credentials');
    this.name = 'AccountDisabledError';
  }
}

export class UserNotFoundError extends Error {
  readonly code = 'USER_NOT_FOUND';

  constructor(readonly userId: string) {
    super('User was not found');
    this.name = 'UserNotFoundError';
  }
}

export class RefreshTokenInvalidError extends Error {
  readonly code = 'REFRESH_TOKEN_INVALID';

  constructor() {
    super('Refresh token is expired, revoked, or unknown');
    this.name = 'RefreshTokenInvalidError';
  }
}

export class RefreshTokenReuseError extends Error {
  readonly code = 'REFRESH_TOKEN_REUSE';

  constructor() {
    super('Refresh token reuse detected; the session family was revoked');
    this.name = 'RefreshTokenReuseError';
  }
}
