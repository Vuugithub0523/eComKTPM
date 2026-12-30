import type { Knex } from 'knex';
import type { ProductEventPayload } from '../../../shared/events/contracts';
import type { SearchPage, SearchRequest, SearchSort } from '../index';
import type {
  PendingSearchDocument,
  SearchRepository,
} from '../application/search.repository';

type Cursor = { value: string | number; productId: string };
type SearchRow = {
  product_id: string;
  version: number;
  document: ProductEventPayload;
  status: string;
  sku: string;
  name: string;
  min_price: string | number;
  max_price: string | number;
  updated_at: Date | string;
};

function readCursor(cursor: string | undefined): Cursor | null {
  if (!cursor) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(cursor, 'base64url').toString('utf8'),
    ) as Partial<Cursor>;
    if (
      (typeof parsed.value === 'string' || typeof parsed.value === 'number') &&
      typeof parsed.productId === 'string'
    )
      return parsed as Cursor;
  } catch {
    // Invalid cursor is rejected below.
  }
  throw new Error('Invalid search cursor');
}

function cursorFor(value: string | number, productId: string): string {
  return Buffer.from(JSON.stringify({ value, productId }), 'utf8').toString(
    'base64url',
  );
}

export function buildVariantPredicate(request: SearchRequest): {
  sql: string;
  bindings: string[];
} | null {
  const clauses: string[] = [];
  const bindings: string[] = [];
  if (request.color) {
    clauses.push("LOWER(v->>'color') = LOWER(?)");
    bindings.push(request.color);
  }
  if (request.size) {
    clauses.push("LOWER(v->>'size') = LOWER(?)");
    bindings.push(request.size);
  }
  return clauses.length > 0 ? { sql: clauses.join(' AND '), bindings } : null;
}

function sortColumn(sort: SearchSort): {
  column: string;
  direction: 'asc' | 'desc';
  value: (row: SearchRow) => string | number;
} {
  switch (sort) {
    case 'NAME_ASC':
      return { column: 'name', direction: 'asc', value: (row) => row.name };
    case 'PRICE_ASC':
      return {
        column: 'min_price',
        direction: 'asc',
        value: (row) => Number(row.min_price),
      };
    case 'PRICE_DESC':
      return {
        column: 'max_price',
        direction: 'desc',
        value: (row) => Number(row.max_price),
      };
    default:
      return {
        column: 'updated_at',
        direction: 'desc',
        value: (row) =>
          row.updated_at instanceof Date
            ? row.updated_at.toISOString()
            : new Date(row.updated_at).toISOString(),
      };
  }
}

export class KnexSearchRepository implements SearchRepository {
  constructor(private readonly knex: Knex) {}

  upsertForReindex(document: ProductEventPayload): Promise<void> {
    return this.knex.transaction((transaction) =>
      this.upsert(document, transaction, true),
    );
  }

  async apply(
    document: ProductEventPayload,
    transaction: unknown,
  ): Promise<void> {
    return this.upsert(document, transaction as Knex.Transaction, false);
  }

  private async upsert(
    document: ProductEventPayload,
    trx: Knex.Transaction,
    allowSameVersion: boolean,
  ): Promise<void> {
    const prices = document.variants.map((variant) => variant.listPrice);
    const minPrice = prices.length ? Math.min(...prices) : 0;
    const maxPrice = prices.length ? Math.max(...prices) : 0;
    await trx.raw(
      `INSERT INTO search.product_documents
       (product_id, version, status, sku, name, slug, description, brand, category_id, category_path, min_price, max_price, document, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?)
       ON CONFLICT (product_id) DO UPDATE SET
         version = EXCLUDED.version, indexed_version = 0, status = EXCLUDED.status, sku = EXCLUDED.sku, name = EXCLUDED.name,
         slug = EXCLUDED.slug, description = EXCLUDED.description, brand = EXCLUDED.brand,
         category_id = EXCLUDED.category_id, category_path = EXCLUDED.category_path,
         min_price = EXCLUDED.min_price, max_price = EXCLUDED.max_price,
         document = EXCLUDED.document, updated_at = EXCLUDED.updated_at
       WHERE search.product_documents.version ${allowSameVersion ? '<=' : '<'} EXCLUDED.version`,
      [
        document.productId,
        document.version,
        document.status,
        document.sku,
        document.name,
        document.slug,
        document.description,
        document.brand,
        document.categoryId,
        [...document.categoryPath],
        minPrice,
        maxPrice,
        JSON.stringify(document),
        document.updatedAt,
      ],
    );
  }

  async pending(limit: number): Promise<PendingSearchDocument[]> {
    const rows = await this.knex
      .withSchema('search')
      .table<SearchRow>('product_documents')
      .select('product_id', 'version', 'document')
      .whereRaw('indexed_version < version')
      .orderBy('updated_at')
      .limit(Math.min(Math.max(limit, 1), 250));
    return rows.map((row) => ({
      productId: row.product_id,
      version: row.version,
      document: row.document,
    }));
  }

  async markIndexed(productId: string, version: number): Promise<void> {
    await this.knex
      .withSchema('search')
      .table('product_documents')
      .where({ product_id: productId, version })
      .update({ indexed_version: version });
  }

  async searchPostgres(request: SearchRequest): Promise<SearchPage> {
    return this.knex.transaction(async (transaction) => {
      await transaction.raw("SET LOCAL statement_timeout = '1000ms'");
      return this.searchIn(transaction, request);
    });
  }

  private async searchIn(
    database: Knex.Transaction,
    request: SearchRequest,
  ): Promise<SearchPage> {
    const limit = Math.min(Math.max(Math.trunc(request.limit ?? 20), 1), 100);
    const sort = sortColumn(request.sort ?? 'UPDATED_DESC');
    const cursor = readCursor(request.cursor);
    const base = database
      .withSchema('search')
      .table<SearchRow>('product_documents')
      .where({ status: 'ACTIVE' });
    if (request.query?.trim()) {
      const needle = `%${request.query.trim().replace(/[\\%_]/g, '\\$&')}%`;
      base.andWhere((q) =>
        q
          .whereILike('name', needle)
          .orWhereILike('sku', needle)
          .orWhereILike('description', needle)
          .orWhereILike('brand', needle),
      );
    }
    if (request.categoryId)
      base.whereRaw('? = ANY(category_path)', [request.categoryId]);
    if (request.brand)
      base.whereRaw('LOWER(brand) = LOWER(?)', [request.brand]);
    if (request.minPrice !== undefined)
      base.where('max_price', '>=', request.minPrice);
    if (request.maxPrice !== undefined)
      base.where('min_price', '<=', request.maxPrice);
    const variantPredicate = buildVariantPredicate(request);
    if (variantPredicate)
      base.whereRaw(
        `EXISTS (SELECT 1 FROM jsonb_array_elements(document->'variants') v WHERE ${variantPredicate.sql})`,
        variantPredicate.bindings,
      );
    const totalRow = await base
      .clone()
      .count<{ count: string }[]>('* as count')
      .first();
    const facetsRow = await database
      .with(
        'filtered',
        base
          .clone()
          .clearSelect()
          .clearOrder()
          .select('brand', 'category_path'),
      )
      .select(
        database.raw(
          'ARRAY(SELECT DISTINCT brand FROM filtered WHERE brand IS NOT NULL ORDER BY brand LIMIT 100) AS brands',
        ),
      )
      .select(
        database.raw(
          'ARRAY(SELECT DISTINCT category FROM filtered CROSS JOIN LATERAL unnest(filtered.category_path) AS facet(category) ORDER BY category LIMIT 100) AS categories',
        ),
      )
      .first<{ brands: string[]; categories: string[] }>();
    if (cursor) {
      const comparison = sort.direction === 'asc' ? '>' : '<';
      base.andWhere((q) =>
        q
          .where(sort.column, comparison, cursor.value)
          .orWhere((tie) =>
            tie
              .where(sort.column, cursor.value)
              .andWhere('product_id', '>', cursor.productId),
          ),
      );
    }
    const rows = await base
      .orderBy(sort.column, sort.direction)
      .orderBy('product_id', 'asc')
      .limit(limit + 1);
    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const last = items.at(-1);
    return {
      items: items.map((row) => row.document),
      total: Number(totalRow?.count ?? 0),
      nextCursor:
        hasMore && last ? cursorFor(sort.value(last), last.product_id) : null,
      facets: {
        brands: facetsRow?.brands ?? [],
        categories: facetsRow?.categories ?? [],
      },
    };
  }
}
