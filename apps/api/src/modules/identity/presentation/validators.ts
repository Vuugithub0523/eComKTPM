import { BadRequestException } from '@nestjs/common';

function asRecord(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new BadRequestException('Request body must be a JSON object');
  }
  return body as Record<string, unknown>;
}

export function readRequiredString(body: unknown, field: string): string {
  const value = asRecord(body)[field];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new BadRequestException(`${field} is required`);
  }
  return value;
}

export function readOptionalString(
  body: unknown,
  field: string,
): string | undefined {
  if (body === undefined || body === null) {
    return undefined;
  }
  const value = asRecord(body)[field];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new BadRequestException(`${field} must be a string`);
  }
  return value.length > 0 ? value : undefined;
}
