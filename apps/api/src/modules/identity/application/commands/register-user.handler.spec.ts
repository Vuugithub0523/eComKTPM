import { RegisterUserHandler } from './register-user.handler';
import { RegisterUserCommand } from './register-user.command';
import type { IdentityEventOutbox } from '../ports/identity-event-outbox';
import type { UserRepository } from '../ports/user.repository';
import type { DomainEvent } from '../../../../shared/events/domain-event';
import {
  EmailAlreadyRegisteredError,
  InvalidEmailError,
  WeakPasswordError,
} from '../../domain/errors';
import { AuthTestBed } from '../../testing/auth-test-bed';

class RecordingOutbox implements IdentityEventOutbox<unknown> {
  readonly events: DomainEvent[] = [];

  async append(event: DomainEvent): Promise<void> {
    this.events.push(event);
  }
}

describe('RegisterUserHandler', () => {
  it('registers a customer and writes UserRegistered with the default tier', async () => {
    const outbox = new RecordingOutbox();
    const bed = new AuthTestBed();
    const handler = new RegisterUserHandler<unknown>(
      bed.hasher,
      bed.users,
      bed.unitOfWork,
      outbox,
      bed.clock,
      bed.createId,
    );

    const result = await handler.execute(
      new RegisterUserCommand(
        '  New.Customer@Example.com ',
        'password1',
        'trace-register',
      ),
    );

    expect(result.email).toBe('new.customer@example.com');
    expect(bed.users.all).toHaveLength(1);
    expect(outbox.events).toHaveLength(1);
    expect(outbox.events[0]).toMatchObject({
      eventType: 'UserRegistered',
      correlationId: 'trace-register',
      payload: {
        userId: result.id,
        email: 'new.customer@example.com',
        initialTier: 3,
      },
    });
  });

  it('maps a unique email violation to EmailAlreadyRegisteredError', async () => {
    const bed = new AuthTestBed();
    const duplicateUsers = {
      save: async () => {
        throw Object.assign(new Error('duplicate key'), { code: '23505' });
      },
      findById: async () => undefined,
      findByEmail: async () => undefined,
    } satisfies UserRepository<unknown>;
    const handler = new RegisterUserHandler<unknown>(
      bed.hasher,
      duplicateUsers,
      bed.unitOfWork,
      bed.outbox,
      bed.clock,
      bed.createId,
    );

    await expect(
      handler.execute(
        new RegisterUserCommand('taken@example.com', 'password1'),
      ),
    ).rejects.toBeInstanceOf(EmailAlreadyRegisteredError);
  });

  it('rejects an invalid email before touching the database', async () => {
    const bed = new AuthTestBed();
    await expect(
      bed.register.execute(
        new RegisterUserCommand('not-an-email', 'password1'),
      ),
    ).rejects.toBeInstanceOf(InvalidEmailError);
  });

  it('rejects a password outside the allowed length', async () => {
    const bed = new AuthTestBed();
    await expect(
      bed.register.execute(
        new RegisterUserCommand('customer@example.com', '1234567'),
      ),
    ).rejects.toBeInstanceOf(WeakPasswordError);
  });
});
