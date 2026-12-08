import type { Email } from '../../domain/email';
import type { User } from '../../domain/user';

export interface UserRepository<TTransaction> {
  save(user: User, transaction: TTransaction): Promise<void>;
  findById(id: string, transaction?: TTransaction): Promise<User | undefined>;
  findByEmail(
    email: Email,
    transaction?: TTransaction,
  ): Promise<User | undefined>;
}
