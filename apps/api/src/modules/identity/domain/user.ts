import { Email } from './email';
import { isRoleName, type RoleName } from './role';

export type UserStatus = 'ACTIVE' | 'DISABLED';

export type UserSnapshot = Readonly<{
  id: string;
  email: string;
  passwordHash: string;
  roleName: RoleName;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}>;

export class User {
  private constructor(
    readonly id: string,
    readonly email: Email,
    private passwordHashValue: string,
    readonly roleName: RoleName,
    private statusValue: UserStatus,
    readonly createdAt: string,
    private updatedAtValue: string,
  ) {}

  static register(input: {
    id: string;
    email: Email;
    passwordHash: string;
    roleName: RoleName;
    now: Date;
  }): User {
    if (!input.id || !input.passwordHash) {
      throw new Error('A user requires an ID and password hash');
    }
    if (!isRoleName(input.roleName)) {
      throw new Error(`Unknown role ${input.roleName}`);
    }
    const timestamp = input.now.toISOString();
    return new User(
      input.id,
      input.email,
      input.passwordHash,
      input.roleName,
      'ACTIVE',
      timestamp,
      timestamp,
    );
  }

  static rehydrate(snapshot: UserSnapshot): User {
    if (!isRoleName(snapshot.roleName)) {
      throw new Error(`Unknown role ${snapshot.roleName}`);
    }
    return new User(
      snapshot.id,
      Email.create(snapshot.email),
      snapshot.passwordHash,
      snapshot.roleName,
      snapshot.status,
      snapshot.createdAt,
      snapshot.updatedAt,
    );
  }

  get passwordHash(): string {
    return this.passwordHashValue;
  }

  get status(): UserStatus {
    return this.statusValue;
  }

  get isActive(): boolean {
    return this.statusValue === 'ACTIVE';
  }

  disable(now: Date): void {
    this.statusValue = 'DISABLED';
    this.updatedAtValue = now.toISOString();
  }

  get snapshot(): UserSnapshot {
    return {
      id: this.id,
      email: this.email.value,
      passwordHash: this.passwordHashValue,
      roleName: this.roleName,
      status: this.statusValue,
      createdAt: this.createdAt,
      updatedAt: this.updatedAtValue,
    };
  }
}
