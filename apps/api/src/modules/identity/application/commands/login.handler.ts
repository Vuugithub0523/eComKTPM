import { CommandHandler } from '@nestjs/cqrs';
import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import type { AuthTokens } from '../auth-result';
import type { IdentityUnitOfWork } from '../ports/identity-unit-of-work';
import type { PasswordHasher } from '../ports/password-hasher';
import type { UserRepository } from '../ports/user.repository';
import { Email } from '../../domain/email';
import {
  AccountDisabledError,
  InvalidCredentialsError,
} from '../../domain/errors';
import {
  IDENTITY_UNIT_OF_WORK,
  ID_GENERATOR,
  PASSWORD_HASHER,
  SESSION_ISSUER,
  USER_REPOSITORY,
} from '../../identity.tokens';
import type { SessionIssuer } from '../services/session-issuer';
import { LoginCommand } from './login.command';

/**
 * A syntactically valid scrypt hash used when the email does not exist so that
 * login takes roughly the same time for unknown and known accounts.
 */
const DUMMY_PASSWORD_HASH = `scrypt$32768$8$3$${'00'.repeat(16)}$${'00'.repeat(64)}`;

@Injectable()
@CommandHandler(LoginCommand)
export class LoginHandler<TTransaction = Knex.Transaction> {
  constructor(
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(USER_REPOSITORY)
    private readonly users: UserRepository<TTransaction>,
    @Inject(IDENTITY_UNIT_OF_WORK)
    private readonly unitOfWork: IdentityUnitOfWork<TTransaction>,
    @Inject(SESSION_ISSUER)
    private readonly sessions: SessionIssuer<TTransaction>,
    @Inject(ID_GENERATOR) private readonly createId: () => string,
  ) {}

  async execute(command: LoginCommand): Promise<AuthTokens> {
    let email: Email;
    try {
      email = Email.create(command.email);
    } catch {
      await this.hasher.verify(command.password, DUMMY_PASSWORD_HASH);
      throw new InvalidCredentialsError();
    }

    const user = await this.users.findByEmail(email);
    if (!user) {
      await this.hasher.verify(command.password, DUMMY_PASSWORD_HASH);
      throw new InvalidCredentialsError();
    }

    const matches = await this.hasher.verify(
      command.password,
      user.passwordHash,
    );
    if (!matches) {
      throw new InvalidCredentialsError();
    }

    if (!user.isActive) {
      throw new AccountDisabledError();
    }

    return this.unitOfWork.execute((transaction) =>
      this.sessions.issue(user, this.createId(), transaction),
    );
  }
}
