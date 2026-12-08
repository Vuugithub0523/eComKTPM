import {
  Inject,
  Injectable,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Knex } from 'knex';
import type { Clock } from '../application/ports/clock';
import type { IdentityUnitOfWork } from '../application/ports/identity-unit-of-work';
import type { PasswordHasher } from '../application/ports/password-hasher';
import type { UserRepository } from '../application/ports/user.repository';
import { isUniqueViolation } from '../application/unique-violation';
import { Email } from '../domain/email';
import { User } from '../domain/user';
import { StructuredLogger } from '../../../shared/logger/structured-logger';
import {
  CLOCK,
  IDENTITY_UNIT_OF_WORK,
  ID_GENERATOR,
  PASSWORD_HASHER,
  USER_REPOSITORY,
} from '../identity.tokens';

/**
 * Creates the first administrator from ADMIN_EMAIL/ADMIN_PASSWORD when it does
 * not exist yet. Running the app again is a no-op.
 */
@Injectable()
export class AdminBootstrap implements OnApplicationBootstrap {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly users: UserRepository<Knex.Transaction>,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(IDENTITY_UNIT_OF_WORK)
    private readonly unitOfWork: IdentityUnitOfWork<Knex.Transaction>,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ID_GENERATOR) private readonly createId: () => string,
    private readonly config: ConfigService,
    private readonly logger: StructuredLogger,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const rawEmail = this.config.get<string>('ADMIN_EMAIL')?.trim();
    const password = this.config.get<string>('ADMIN_PASSWORD');
    if (!rawEmail || !password) {
      return;
    }

    let email: Email;
    try {
      email = Email.create(rawEmail);
    } catch {
      this.logger.warn('ADMIN_EMAIL is invalid; skipping admin bootstrap');
      return;
    }

    if (await this.users.findByEmail(email)) {
      return;
    }

    const now = this.clock.now();
    const passwordHash = await this.hasher.hash(password);
    const admin = User.register({
      id: this.createId(),
      email,
      passwordHash,
      roleName: 'ADMIN',
      now,
    });

    try {
      await this.unitOfWork.execute((transaction) =>
        this.users.save(admin, transaction),
      );
      this.logger.log(`Created administrator account ${email.value}`);
    } catch (error) {
      if (isUniqueViolation(error)) {
        return;
      }
      this.logger.error('Administrator bootstrap failed', error);
    }
  }
}
