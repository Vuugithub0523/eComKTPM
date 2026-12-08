import { QueryHandler } from '@nestjs/cqrs';
import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import type { AuthenticatedUser } from '../auth-result';
import type { UserRepository } from '../ports/user.repository';
import { UserNotFoundError } from '../../domain/errors';
import { permissionsFor } from '../../domain/role';
import { USER_REPOSITORY } from '../../identity.tokens';
import { GetCurrentUserQuery } from './get-current-user.query';

@Injectable()
@QueryHandler(GetCurrentUserQuery)
export class GetCurrentUserHandler<TTransaction = Knex.Transaction> {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly users: UserRepository<TTransaction>,
  ) {}

  async execute(query: GetCurrentUserQuery): Promise<AuthenticatedUser> {
    const user = await this.users.findById(query.userId);
    if (!user || !user.isActive) {
      throw new UserNotFoundError(query.userId);
    }
    const roles = [user.roleName];
    return {
      id: user.id,
      email: user.email.value,
      roles,
      permissions: permissionsFor(roles),
    };
  }
}
