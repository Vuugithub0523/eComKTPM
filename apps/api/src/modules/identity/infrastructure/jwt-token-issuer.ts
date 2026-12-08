import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import type { RoleName } from '../domain/role';
import type {
  IssuedAccessToken,
  TokenIssuer,
} from '../application/ports/token-issuer';

@Injectable()
export class JwtTokenIssuer implements TokenIssuer {
  private readonly expiresIn: number;

  constructor(
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    this.expiresIn = Number(
      config.get<string>('JWT_ACCESS_TTL_SECONDS') ?? 900,
    );
  }

  async issue(input: {
    userId: string;
    roles: readonly RoleName[];
    permissions: readonly string[];
  }): Promise<IssuedAccessToken> {
    const jti = randomUUID();
    const token = await this.jwt.signAsync(
      {
        sub: input.userId,
        roles: input.roles,
        permissions: input.permissions,
      },
      {
        jwtid: jti,
        expiresIn: this.expiresIn,
        algorithm: 'HS256',
      },
    );
    const decoded = this.jwt.decode(token) as { exp?: number } | null;
    if (!decoded?.exp) {
      throw new Error('Issued access token is missing an expiry');
    }
    return {
      token,
      jti,
      expiresIn: this.expiresIn,
      expiresAt: new Date(decoded.exp * 1000),
    };
  }
}
