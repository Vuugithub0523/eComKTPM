import type { Clock } from '../application/ports/clock';
import type { TokenIssuer } from '../application/ports/token-issuer';

export class FakeTokenIssuer implements TokenIssuer {
  private sequence = 0;

  constructor(
    private readonly clock: Clock,
    private readonly ttlSeconds = 900,
  ) {}

  async issue(input: {
    userId: string;
    roles: readonly string[];
    permissions: readonly string[];
  }) {
    this.sequence += 1;
    const jti = `access-${this.sequence}`;
    return {
      token: `token.${jti}.${input.userId}`,
      jti,
      expiresIn: this.ttlSeconds,
      expiresAt: new Date(this.clock.now().getTime() + this.ttlSeconds * 1000),
    };
  }
}
