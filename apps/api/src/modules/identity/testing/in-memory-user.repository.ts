import type { Email } from '../domain/email';
import type { User } from '../domain/user';
import type { UserRepository } from '../application/ports/user.repository';

export class InMemoryUserRepository implements UserRepository<unknown> {
  private readonly users = new Map<string, User>();

  async save(user: User, _transaction: unknown): Promise<void> {
    this.users.set(user.id, user);
  }

  async findById(
    id: string,
    _transaction?: unknown,
  ): Promise<User | undefined> {
    return this.users.get(id);
  }

  async findByEmail(
    email: Email,
    _transaction?: unknown,
  ): Promise<User | undefined> {
    return [...this.users.values()].find(
      (user) => user.email.value === email.value,
    );
  }

  get all(): readonly User[] {
    return [...this.users.values()];
  }
}
