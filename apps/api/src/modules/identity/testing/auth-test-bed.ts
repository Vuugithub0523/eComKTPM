import type { DomainEvent } from '../../../shared/events/domain-event';
import type { IdentityEventOutbox } from '../application/ports/identity-event-outbox';
import { LoginHandler } from '../application/commands/login.handler';
import { LogoutHandler } from '../application/commands/logout.handler';
import { RefreshTokenHandler } from '../application/commands/refresh-token.handler';
import { RegisterUserHandler } from '../application/commands/register-user.handler';
import { GetCurrentUserHandler } from '../application/queries/get-current-user.handler';
import { SessionIssuer } from '../application/services/session-issuer';
import { Email } from '../domain/email';
import type { RoleName } from '../domain/role';
import { User } from '../domain/user';
import { CryptoTokenGenerator } from '../infrastructure/secure-token-generator';
import { FakeClock } from './fake-clock';
import { FakePasswordHasher } from './fake-password-hasher';
import { FakeTokenIssuer } from './fake-token-issuer';
import { InMemoryIdentityUnitOfWork } from './in-memory-identity-unit-of-work';
import { InMemoryRefreshTokenRepository } from './in-memory-refresh-token.repository';
import { InMemoryRevokedTokenWriter } from './in-memory-revoked-token.writer';
import { InMemoryUserRepository } from './in-memory-user.repository';

/**
 * Wires the Identity handlers against in-memory adapters so integration-style
 * flows can be exercised without Nest, Postgres, or a message broker.
 */
export class AuthTestBed {
  readonly clock = new FakeClock();
  readonly hasher = new FakePasswordHasher();
  readonly users = new InMemoryUserRepository();
  readonly refreshTokens = new InMemoryRefreshTokenRepository();
  readonly revokedTokens = new InMemoryRevokedTokenWriter();
  readonly unitOfWork = new InMemoryIdentityUnitOfWork();
  readonly events: DomainEvent[] = [];
  readonly tokenGenerator = new CryptoTokenGenerator();
  readonly refreshTtlMs = 7 * 24 * 60 * 60 * 1000;

  private sequence = 0;
  readonly createId = (): string => `id-${++this.sequence}`;

  readonly outbox: IdentityEventOutbox<unknown> = {
    append: async (event: DomainEvent): Promise<void> => {
      this.events.push(event);
    },
  };

  readonly sessions: SessionIssuer<unknown>;
  readonly register: RegisterUserHandler<unknown>;
  readonly login: LoginHandler<unknown>;
  readonly refresh: RefreshTokenHandler<unknown>;
  readonly logout: LogoutHandler<unknown>;
  readonly currentUser: GetCurrentUserHandler<unknown>;

  constructor() {
    this.sessions = new SessionIssuer(
      new FakeTokenIssuer(this.clock),
      this.tokenGenerator,
      this.refreshTokens,
      this.refreshTtlMs,
      this.clock,
      this.createId,
    );
    this.register = new RegisterUserHandler(
      this.hasher,
      this.users,
      this.unitOfWork,
      this.outbox,
      this.clock,
      this.createId,
    );
    this.login = new LoginHandler(
      this.hasher,
      this.users,
      this.unitOfWork,
      this.sessions,
      this.createId,
    );
    this.refresh = new RefreshTokenHandler(
      this.refreshTokens,
      this.users,
      this.unitOfWork,
      this.revokedTokens,
      this.sessions,
      this.tokenGenerator,
      this.clock,
    );
    this.logout = new LogoutHandler(
      this.refreshTokens,
      this.revokedTokens,
      this.unitOfWork,
      this.tokenGenerator,
      this.clock,
    );
    this.currentUser = new GetCurrentUserHandler(this.users);
  }

  async seedUser(input?: {
    id?: string;
    email?: string;
    password?: string;
    role?: RoleName;
    disabled?: boolean;
  }): Promise<User> {
    const password = input?.password ?? 'password1';
    const user = User.register({
      id: input?.id ?? this.createId(),
      email: Email.create(input?.email ?? 'customer@example.com'),
      passwordHash: await this.hasher.hash(password),
      roleName: input?.role ?? 'CUSTOMER',
      now: this.clock.now(),
    });
    if (input?.disabled) {
      user.disable(this.clock.now());
    }
    await this.users.save(user, undefined);
    return user;
  }
}
