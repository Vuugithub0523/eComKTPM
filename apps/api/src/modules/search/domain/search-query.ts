import { createHash } from 'node:crypto';
import { InvalidSearchRequestError } from '../application/search.errors';
import type { SearchRequest } from '../application/search.ports';

export type SearchSort = NonNullable<SearchRequest['sort']>;

export type NormalizedSearchRequest = Readonly<{
  q: string;
  category?: string;
  brand?: string;
  color?: string;
  size?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  sort: SearchSort;
  limit: number;
  cursor?: string;
}>;

export type SearchCursor = Readonly<{
  source: 'elasticsearch' | 'postgres';
  fingerprint: string;
  sort: SearchSort;
  after: readonly (number | string)[];
}>;

export type ParsedSearchCursor = Pick<SearchCursor, 'source' | 'after'>;

export function normalizeSearchRequest(
  input: SearchRequest,
): NormalizedSearchRequest {
  const sort = input.sort ?? 'relevance';
  if (!['relevance', 'price_asc', 'price_desc', 'name'].includes(sort)) {
    throw new InvalidSearchRequestError('Unsupported sort order');
  }
  const limit = input.limit ?? 20;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    throw new InvalidSearchRequestError(
      'limit must be an integer from 1 to 100',
    );
  }
  const minPrice = optionalPrice(input.minPrice, 'minPrice');
  const maxPrice = optionalPrice(input.maxPrice, 'maxPrice');
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    throw new InvalidSearchRequestError(
      'minPrice cannot be greater than maxPrice',
    );
  }
  if (input.inStock !== undefined && typeof input.inStock !== 'boolean') {
    throw new InvalidSearchRequestError('inStock must be a boolean');
  }
  const q = optionalText(input.q, 'q') ?? '';
  const category = optionalText(input.category, 'category');
  const brand = optionalText(input.brand, 'brand');
  const color = optionalText(input.color, 'color');
  const size = optionalText(input.size, 'size');
  if (
    input.cursor !== undefined &&
    (typeof input.cursor !== 'string' || input.cursor.length > 2_048)
  ) {
    throw new InvalidSearchRequestError(
      'cursor must be a string no longer than 2048 characters',
    );
  }
  return {
    q,
    ...(category ? { category } : {}),
    ...(brand ? { brand } : {}),
    ...(color ? { color } : {}),
    ...(size ? { size } : {}),
    ...(minPrice !== undefined ? { minPrice } : {}),
    ...(maxPrice !== undefined ? { maxPrice } : {}),
    ...(input.inStock !== undefined ? { inStock: input.inStock } : {}),
    sort,
    limit,
    ...(input.cursor ? { cursor: input.cursor } : {}),
  };
}

export function createSearchCursor(
  request: NormalizedSearchRequest,
  after: readonly (number | string)[],
  source: SearchCursor['source'],
): string {
  const cursor: SearchCursor = {
    source,
    fingerprint: searchFingerprint(request),
    sort: request.sort,
    after,
  };
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

export function parseSearchCursor(
  raw: string | undefined,
  request: NormalizedSearchRequest,
): ParsedSearchCursor | undefined {
  if (!raw) {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    );
    if (!isSearchCursor(parsed)) {
      throw new Error('Malformed cursor');
    }
    const cursor = parsed;
    if (
      cursor.fingerprint !== searchFingerprint(request) ||
      (cursor.source !== 'elasticsearch' && cursor.source !== 'postgres') ||
      cursor.sort !== request.sort ||
      !Array.isArray(cursor.after) ||
      cursor.after.length !== 2 ||
      typeof cursor.after[1] !== 'string' ||
      (request.sort === 'name'
        ? typeof cursor.after[0] !== 'string'
        : typeof cursor.after[0] !== 'number' ||
          !Number.isFinite(cursor.after[0]))
    ) {
      throw new Error('Cursor does not match this search');
    }
    return { source: cursor.source, after: cursor.after };
  } catch (error) {
    throw new InvalidSearchRequestError(
      error instanceof Error ? error.message : 'Invalid search cursor',
    );
  }
}

function isSearchCursor(value: unknown): value is SearchCursor {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const cursor = value as Record<string, unknown>;
  return (
    typeof cursor.fingerprint === 'string' &&
    (cursor.source === 'elasticsearch' || cursor.source === 'postgres') &&
    (cursor.sort === 'relevance' ||
      cursor.sort === 'price_asc' ||
      cursor.sort === 'price_desc' ||
      cursor.sort === 'name') &&
    Array.isArray(cursor.after) &&
    cursor.after.length === 2 &&
    (typeof cursor.after[0] === 'number' ||
      typeof cursor.after[0] === 'string') &&
    typeof cursor.after[1] === 'string'
  );
}

function searchFingerprint(request: NormalizedSearchRequest): string {
  const filters = {
    q: request.q,
    category: request.category,
    brand: request.brand,
    color: request.color,
    size: request.size,
    minPrice: request.minPrice,
    maxPrice: request.maxPrice,
    inStock: request.inStock,
    sort: request.sort,
  };
  return createHash('sha256').update(JSON.stringify(filters)).digest('hex');
}

function optionalText(value: unknown, field: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string' || value.length > 120) {
    throw new InvalidSearchRequestError(
      `${field} must be a string no longer than 120 characters`,
    );
  }
  const normalized = value.trim();
  return normalized || undefined;
}

function optionalPrice(value: unknown, field: string): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new InvalidSearchRequestError(
      `${field} must be a non-negative finite number`,
    );
  }
  return value;
}
