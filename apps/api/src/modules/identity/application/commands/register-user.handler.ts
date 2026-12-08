import { CommandHandler } from '@nestjs/cqrs';
import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import type { Clock } from '../ports/clock';
import type { IdentityEventOutbox } from '../ports/identity-event-outbox';
import type { IdentityUnitOfWork } from '../ports/identity-unit-of-work';
import type { PasswordHasher } from '../ports/password-hasher';
import type { UserRepository } from '../ports/user.repository';
import { Email } from '../../domain/email';
import { EmailAlreadyRegisteredError } from '../../domain/errors';
import { assertValidPassword } from '../../domain/password-policy';
import { User } from '../../domain/user';
import {
  CLOCK,
  IDENTITY_EVENT_OUTBOX,
  IDENTITY_UNIT_OF_WORK,
  ID_GENERATOR,
  PASSWORD_HASHER,
  USER_REPOSITORY,
} from '../../identity.tokens';
import { isUniqueViolation } from '../unique-violation';
import { RegisterUserCommand } from './register-user.command';

export type RegisteredUser = Readonly<{ id: string; email: string }>;

export const INITIAL_TIER = 3;

@Injectable()
@CommandHandler(RegisterUserCommand)
export class RegisterUserHandler<TTransaction = Knex.Transaction> {
  constructor(
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(USER_REPOSITORY)
    private readonly users: UserRepository<TTransaction>,
    @Inject(IDENTITY_UNIT_OF_WORK)
    private readonly unitOfWork: IdentityUnitOfWork<TTransaction>,
    @Inject(IDENTITY_EVENT_OUTBOX)
    private readonly outbox: IdentityEventOutbox<TTransaction>,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ID_GENERATOR) private readonly createId: () => string,
  ) {}

  async execute(command: RegisterUserCommand): Promise<RegisteredUser> {
    const email = Email.create(command.email);
    assertValidPassword(command.password);

    const passwordHash = await this.hasher.hash(command.password);
    const now = this.clock.now();
    const user = User.register({
      id: this.createId(),
      email,
      passwordHash,
      roleName: 'CUSTOMER',
      now,
    });

    try {
      await this.unitOfWork.execute(async (transaction) => {
        await this.users.save(user, transaction);
        await this.outbox.append(
          {
            eventId: this.createId(),
            occurredAt: now.toISOString(),
            correlationId: command.correlationId ?? this.createId(),
            version: 1,
            eventType: 'UserRegistered',
            payload: {
              userId: user.id,
              email: email.value,
              initialTier: INITIAL_TIER,
            },
          },
          transaction,
        );
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new EmailAlreadyRegisteredError(email.value);
      }
      throw error;
    }

    return { id: user.id, email: email.value };
  }
}
