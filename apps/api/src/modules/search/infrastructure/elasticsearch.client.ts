import type { SearchPage, SearchRequest, SearchSort } from '../index';
import type { PendingSearchDocument } from '../application/search.repository';
import type { SearchEngine } from '../application/search-engine';

type EsHit = {
  _source: PendingSearchDocument['document'];
  sort?: (string | number)[];
};
const INDEX = 'ecom-products-v1';

function cursorFor(value: string | number, productId: string): string {
  return Buffer.from(JSON.stringify({ value, productId }), 'utf8').toString(
    'base64url',
  );
}

function readCursor(
  cursor?: string,
): { value: string | number; productId: string } | null {
  if (!cursor) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(cursor, 'base64url').toString('utf8'),
    ) as Record<string, unknown>;
    if (
      (typeof parsed.value === 'string' || typeof parsed.value === 'number') &&
      typeof parsed.productId === 'string'
    ) {
      return { value: parsed.value, productId: parsed.productId };
    }
  } catch {
    // Invalid cursor rejected below.
  }
  throw new Error('Invalid search cursor');
}

function sortSpec(sort: SearchSort = 'UPDATED_DESC') {
  switch (sort) {
    case 'NAME_ASC':
      return [{ 'name.keyword': 'asc' }, { productId: 'asc' }];
    case 'PRICE_ASC':
      return [{ minPrice: 'asc' }, { productId: 'asc' }];
    case 'PRICE_DESC':
      return [{ maxPrice: 'desc' }, { productId: 'asc' }];
    default:
      return [{ updatedAt: 'desc' }, { productId: 'asc' }];
  }
}

export class ElasticsearchClient implements SearchEngine {
  private indexReady: Promise<void> | undefined;

  constructor(private readonly baseUrl: string) {}

  async ensureIndex(): Promise<void> {
    if (!this.indexReady) this.indexReady = this.createIndex();
    try {
      await this.indexReady;
    } catch (error) {
      this.indexReady = undefined;
      throw error;
    }
  }

  private async createIndex(): Promise<void> {
    const head = await fetch(`${this.baseUrl}/${INDEX}`, {
      method: 'HEAD',
      signal: AbortSignal.timeout(1_000),
    });
    if (head.ok) return;
    if (head.status !== 404)
      throw new Error(`Elasticsearch index check failed: ${head.status}`);
    const response = await fetch(`${this.baseUrl}/${INDEX}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        mappings: {
          properties: {
            productId: { type: 'keyword' },
            status: { type: 'keyword' },
            sku: { type: 'keyword' },
            slug: { type: 'keyword' },
            name: { type: 'text', fields: { keyword: { type: 'keyword' } } },
            description: { type: 'text' },
            brand: { type: 'keyword' },
            categoryId: { type: 'keyword' },
            categoryPath: { type: 'keyword' },
            minPrice: { type: 'double' },
            maxPrice: { type: 'double' },
            updatedAt: { type: 'date' },
            variants: {
              type: 'nested',
              properties: {
                variantId: { type: 'keyword' },
                sku: { type: 'keyword' },
                color: { type: 'keyword' },
                size: { type: 'keyword' },
                listPrice: { type: 'double' },
                currency: { type: 'keyword' },
              },
            },
          },
        },
      }),
      signal: AbortSignal.timeout(1_000),
    });
    if (!response.ok) {
      let errorType: string | undefined;
      try {
        const body = (await response.json()) as { error?: { type?: string } };
        errorType = body.error?.type;
      } catch {
        // Preserve the HTTP status in the error below when Elasticsearch has no JSON body.
      }
      if (
        response.status !== 400 ||
        errorType !== 'resource_already_exists_exception'
      ) {
        throw new Error(
          `Elasticsearch index creation failed: ${response.status}${errorType ? ` (${errorType})` : ''}`,
        );
      }
    }
  }

  async index(entry: PendingSearchDocument): Promise<void> {
    await this.ensureIndex();
    const document = entry.document;
    const prices = document.variants.map((variant) => variant.listPrice);
    const source = {
      ...document,
      productId: document.productId,
      minPrice: prices.length ? Math.min(...prices) : 0,
      maxPrice: prices.length ? Math.max(...prices) : 0,
    };
    const url = `${this.baseUrl}/${INDEX}/_doc/${encodeURIComponent(entry.productId)}?version=${entry.version}&version_type=external_gte`;
    const response = await fetch(url, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(source),
      signal: AbortSignal.timeout(3_000),
    });
    if (!response.ok && response.status !== 409)
      throw new Error(`Elasticsearch indexing failed: ${response.status}`);
  }

  async search(request: SearchRequest): Promise<SearchPage> {
    await this.ensureIndex();
    const must: unknown[] = [];
    if (request.query?.trim())
      must.push({
        multi_match: {
          query: request.query.trim(),
          fields: ['name^3', 'sku^2', 'description', 'brand'],
        },
      });
    const filters: unknown[] = [{ term: { status: 'ACTIVE' } }];
    if (request.categoryId)
      filters.push({ term: { categoryPath: request.categoryId } });
    if (request.brand)
      filters.push({
        term: { brand: { value: request.brand, case_insensitive: true } },
      });
    if (request.minPrice !== undefined)
      filters.push({ range: { maxPrice: { gte: request.minPrice } } });
    if (request.maxPrice !== undefined)
      filters.push({ range: { minPrice: { lte: request.maxPrice } } });
    const variantFilters: unknown[] = [];
    if (request.color)
      variantFilters.push({
        term: {
          'variants.color': { value: request.color, case_insensitive: true },
        },
      });
    if (request.size)
      variantFilters.push({
        term: {
          'variants.size': { value: request.size, case_insensitive: true },
        },
      });
    if (variantFilters.length)
      filters.push({
        nested: {
          path: 'variants',
          query: { bool: { filter: variantFilters } },
        },
      });
    const limit = Math.min(Math.max(Math.trunc(request.limit ?? 20), 1), 100);
    const cursor = readCursor(request.cursor);
    const fieldSort = sortSpec(request.sort);
    const sortValues = cursor ? [cursor.value, cursor.productId] : undefined;
    const response = await fetch(`${this.baseUrl}/${INDEX}/_search`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        size: limit,
        query: { bool: { must, filter: filters } },
        sort: fieldSort,
        ...(sortValues ? { search_after: sortValues } : {}),
        aggs: {
          brands: { terms: { field: 'brand', size: 100 } },
          categories: { terms: { field: 'categoryPath', size: 100 } },
        },
      }),
      signal: AbortSignal.timeout(1_500),
    });
    if (!response.ok)
      throw new Error(`Elasticsearch search failed: ${response.status}`);
    const body = (await response.json()) as {
      hits?: { total?: { value?: number } | number; hits?: EsHit[] };
      aggregations?: {
        brands?: { buckets?: { key: string }[] };
        categories?: { buckets?: { key: string }[] };
      };
    };
    const hits = body.hits?.hits ?? [];
    const last = hits.at(-1);
    const sortValue = last?.sort?.[0];
    const productId = last?.sort?.[1];
    const total =
      typeof body.hits?.total === 'number'
        ? body.hits.total
        : (body.hits?.total?.value ?? 0);
    return {
      items: hits.map((hit) => hit._source),
      total,
      nextCursor:
        hits.length === limit &&
        (typeof sortValue === 'string' || typeof sortValue === 'number') &&
        typeof productId === 'string'
          ? cursorFor(sortValue, productId)
          : null,
      facets: {
        brands: (body.aggregations?.brands?.buckets ?? []).map(
          (bucket) => bucket.key,
        ),
        categories: (body.aggregations?.categories?.buckets ?? []).map(
          (bucket) => bucket.key,
        ),
      },
    };
  }
}
