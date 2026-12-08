export interface SecureTokenGenerator {
  generate(): string;
  hash(token: string): string;
}
