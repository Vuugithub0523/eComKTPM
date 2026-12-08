import { createHash, randomBytes } from 'node:crypto';
import type { SecureTokenGenerator } from '../application/ports/secure-token-generator';

export class CryptoTokenGenerator implements SecureTokenGenerator {
  generate(): string {
    return randomBytes(32).toString('base64url');
  }

  hash(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }
}
