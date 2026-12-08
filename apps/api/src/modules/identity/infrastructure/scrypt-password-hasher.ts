import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';
import type { PasswordHasher } from '../application/ports/password-hasher';

const scrypt = (
  password: string,
  salt: Buffer,
  keyLength: number,
  options: ScryptOptions,
): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, options, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(derivedKey);
    });
  });

const COST = 32_768;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 3;
const KEY_LENGTH = 64;
const MAX_MEMORY = 256 * 1024 * 1024;

export class ScryptPasswordHasher implements PasswordHasher {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(16);
    const derived = (await scrypt(password, salt, KEY_LENGTH, {
      N: COST,
      r: BLOCK_SIZE,
      p: PARALLELIZATION,
      maxmem: MAX_MEMORY,
    })) as Buffer;
    return [
      'scrypt',
      COST,
      BLOCK_SIZE,
      PARALLELIZATION,
      salt.toString('hex'),
      derived.toString('hex'),
    ].join('$');
  }

  async verify(password: string, passwordHash: string): Promise<boolean> {
    const parts = passwordHash.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') {
      return false;
    }
    const [, cost, blockSize, parallelization, saltHex, hashHex] = parts;
    if (!cost || !blockSize || !parallelization || !saltHex || !hashHex) {
      return false;
    }
    const expected = Buffer.from(hashHex, 'hex');
    if (expected.length !== KEY_LENGTH) {
      return false;
    }
    try {
      const derived = (await scrypt(
        password,
        Buffer.from(saltHex, 'hex'),
        expected.length,
        {
          N: Number(cost),
          r: Number(blockSize),
          p: Number(parallelization),
          maxmem: MAX_MEMORY,
        },
      )) as Buffer;
      return timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }
}
