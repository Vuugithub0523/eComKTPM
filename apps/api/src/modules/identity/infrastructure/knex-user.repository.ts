import type { Knex } from 'knex';
import type { UserRepository } from '../application/ports/user.repository';
import type { Email } from '../domain/email';
import { isRoleName } from '../domain/role';
import { User, type UserSnapshot, type UserStatus } from '../domain/user';

type UserRow = {
  id: string;
  email: string;
  password_hash: string;
  role_name: string;
  status: UserStatus;
  created_at: Date | string;
  updated_at: Date | string;
};

export class KnexUserRepository implements UserRepository<Knex.Transaction> {
  constructor(private readonly knex: Knex) {}

  async save(user: User, transaction: Knex.Transaction): Promise<void> {
    const snapshot = user.snapshot;
    await transaction
      .withSchema('identity')
      .table('users')
      .insert({
        id: snapshot.id,
        email: snapshot.email,
        password_hash: snapshot.passwordHash,
        role_name: snapshot.roleName,
        status: snapshot.status,
        created_at: snapshot.createdAt,
        updated_at: snapshot.updatedAt,
      })
      .onConflict('id')
      .merge({
        password_hash: snapshot.passwordHash,
        role_name: snapshot.roleName,
        status: snapshot.status,
        updated_at: snapshot.updatedAt,
      });
  }

  async findById(
    id: string,
    transaction?: Knex.Transaction,
  ): Promise<User | undefined> {
    const row = await (transaction ?? this.knex)
      .withSchema('identity')
      .table<UserRow>('users')
      .where('id', id)
      .first();
    return row ? this.toUser(row) : undefined;
  }

  async findByEmail(
    email: Email,
    transaction?: Knex.Transaction,
  ): Promise<User | undefined> {
    const row = await (transaction ?? this.knex)
      .withSchema('identity')
      .table<UserRow>('users')
      .where('email', email.value)
      .first();
    return row ? this.toUser(row) : undefined;
  }

  private toUser(row: UserRow): User {
    if (!isRoleName(row.role_name)) {
      throw new Error(`User ${row.id} has unknown role ${row.role_name}`);
    }
    const snapshot: UserSnapshot = {
      id: row.id,
      email: row.email,
      passwordHash: row.password_hash,
      roleName: row.role_name,
      status: row.status,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
    return User.rehydrate(snapshot);
  }
}
