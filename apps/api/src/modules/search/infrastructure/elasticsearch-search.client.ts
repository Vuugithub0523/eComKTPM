import type { SearchPage } from '../application/search.repository';
import type {
  NormalizedSearchRequest,
  SearchSort,
} from '../domain/search-query';
import type { ProductDocument } from '../domain/product-document';

type SearchHit = {
  _source?: Record<string, unknown>;
  sort?: unknown[];
};

type SearchResponse = {
  hits?: {
    total?: number | { value?: number };
    hits?: SearchHit[];
  };
  aggregations?: Record<string, unknown>;
};

export class ElasticsearchSearchClient {
  constructor(
    private readonly baseUrl: string,
    private readonly index: string,
    private readonly timeoutMs: number,
    private readonly fetcher: typeof fetch = fetch,
  ) {
    if (!/^https?:\/\//i.test(baseUrl)) {
      throw new Error('ELASTICSEARCH_URL must be an HTTP(S) URL');
    }
    if (!/^[a-z0-9][a-z0-9._-]*$/.test(index)) {
      throw new Error('SEARCH_ELASTICSEARCH_INDEX is invalid');
    }
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
      throw new Error('SEARCH_ELASTICSEARCH_TIMEOUT_MS must be positive');
    }
  }

  async ensureIndex(): Promise<void> {
    const url = `${this.baseUrl.replace(/\/+$/, '')}/${this.index}`;
    const existing = await this.request(url, { method: 'HEAD' });
    if (existing.status === 200) {
      return;
    }
    if (existing.status !== 404) {
      throw new Error(
        `Elasticsearch index check failed with HTTP ${existing.status}`,
      );
    }
    const created = await this.request(url, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        mappings: {
          properties: {
            productId: { type: 'keyword' },
            isActive: { type: 'boolean' },
            name: {
              type: 'text',
              fields: { keyword: { type: 'keyword', ignore_above: 256 } },
            },
            category: { type: 'keyword' },
            brand: { type: 'keyword' },
            mainImage: { type: 'keyword', index: false },
            minPrice: { type: 'double' },
            maxPrice: { type: 'double' },
            colors: { type: 'keyword' },
            sizes: { type: 'keyword' },
            inStock: { type: 'boolean' },
            variants: {
              type: 'nested',
              properties: {
                variantId: { type: 'keyword' },
                color: { type: 'keyword' },
                size: { type: 'keyword' },
                price: { type: 'double' },
                availableQuantity: { type: 'integer' },
              },
            },
          },
        },
      }),
    });
    if (created.ok) {
      return;
    }
    const responseText = await created.text();
    if (
      created.status === 400 &&
      responseText.includes('resource_already_exists_exception')
    ) {
      return;
    }
    throw new Error(
      `Elasticsearch index creation failed with HTTP ${created.status}: ${responseText}`,
    );
  }

  async indexDocument(document: ProductDocument): Promise<void> {
    const endpoint = `${this.baseUrl.replace(/\/+$/, '')}/${this.index}/_doc/${encodeURIComponent(document.productId)}?version=${document.version}&version_type=external_gte`;
    const response = await this.request(endpoint, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        productId: document.productId,
        isActive: document.isActive,
        name: document.name,
        category: document.category,
        brand: document.brand,
        mainImage: document.mainImage,
        minPrice: document.minPrice,
        maxPrice: document.maxPrice,
        colors: document.colors,
        sizes: document.sizes,
        variants: document.variants,
        inStock: document.variants.some(
          (variant) => (variant.availableQuantity ?? 0) > 0,
        ),
      }),
    });
    if (!response.ok) {
      throw new Error(
        `Elasticsearch document indexing failed with HTTP ${response.status}: ${await response.text()}`,
      );
    }
  }

  async search(
    request: NormalizedSearchRequest,
    after: readonly (number | string)[] | undefined,
  ): Promise<SearchPage> {
    const response = await this.request(
      `${this.baseUrl.replace(/\/+$/, '')}/${this.index}/_search`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(this.queryBody(request, after)),
      },
    );
    if (!response.ok) {
      throw new Error(
        `Elasticsearch search failed with HTTP ${response.status}: ${await response.text()}`,
      );
    }
    const body = readSearchResponse(await response.json());
    const hits = body.hits?.hits ?? [];
    const hasMore = hits.length > request.limit;
    const pageHits = hasMore ? hits.slice(0, request.limit) : hits;
    const items = pageHits.map((hit) => readSearchItem(hit._source));
    const lastSort = pageHits.at(-1)?.sort;
    const facets = readFacets(body.aggregations);
    const total = body.hits?.total;
    return {
      items,
      total:
        typeof total === 'number'
          ? total
          : typeof total?.value === 'number'
            ? total.value
            : 0,
      facets,
      nextAfter: hasMore && lastSort ? normalizeSortValues(lastSort) : null,
    };
  }

  private queryBody(
    request: NormalizedSearchRequest,
    after: readonly (number | string)[] | undefined,
  ): Readonly<Record<string, unknown>> {
    const filters: Record<string, unknown>[] = [];
    filters.push({ term: { isActive: true } });
    if (request.category) {
      filters.push({ term: { category: request.category } });
    }
    if (request.brand) {
      filters.push({ term: { brand: request.brand } });
    }
    const variantFilters: Record<string, unknown>[] = [];
    if (request.color) {
      variantFilters.push({ term: { 'variants.color': request.color } });
    }
    if (request.size) {
      variantFilters.push({ term: { 'variants.size': request.size } });
    }
    if (request.minPrice !== undefined) {
      variantFilters.push({
        range: { 'variants.price': { gte: request.minPrice } },
      });
    }
    if (request.maxPrice !== undefined) {
      variantFilters.push({
        range: { 'variants.price': { lte: request.maxPrice } },
      });
    }
    if (request.inStock === true) {
      variantFilters.push({
        range: { 'variants.availableQuantity': { gt: 0 } },
      });
    }
    const variantMustNot =
      request.inStock === false
        ? [{ range: { 'variants.availableQuantity': { gt: 0 } } }]
        : [];
    if (variantFilters.length > 0 || variantMustNot.length > 0) {
      filters.push({
        nested: {
          path: 'variants',
          query: {
            bool: {
              ...(variantFilters.length ? { filter: variantFilters } : {}),
              ...(variantMustNot.length ? { must_not: variantMustNot } : {}),
            },
          },
        },
      });
    }
    const query: Record<string, unknown> = {
      bool: {
        ...(request.q
          ? {
              must: [
                {
                  multi_match: {
                    query: request.q,
                    fields: ['name^3', 'brand^2', 'category'],
                  },
                },
              ],
            }
          : {}),
        ...(filters.length ? { filter: filters } : {}),
      },
    };
    const body: Record<string, unknown> = {
      size: request.limit + 1,
      track_total_hits: true,
      query,
      aggs: {
        categories: { terms: { field: 'category', size: 100 } },
        brands: { terms: { field: 'brand', size: 100 } },
        colors: { terms: { field: 'colors', size: 100 } },
        sizes: { terms: { field: 'sizes', size: 100 } },
      },
      sort: elasticSort(request.sort),
    };
    if (after) {
      body.search_after = after;
    }
    return body;
  }

  private request(url: string, init: RequestInit): Promise<Response> {
    return this.fetcher(url, {
      ...init,
      signal: AbortSignal.timeout(this.timeoutMs),
    });
  }
}

function elasticSort(sort: SearchSort): readonly Record<string, unknown>[] {
  if (sort === 'price_asc') {
    return [{ minPrice: 'asc' }, { productId: 'asc' }];
  }
  if (sort === 'price_desc') {
    return [{ minPrice: 'desc' }, { productId: 'asc' }];
  }
  if (sort === 'name') {
    return [{ 'name.keyword': 'asc' }, { productId: 'asc' }];
  }
  return [{ _score: 'desc' }, { productId: 'asc' }];
}

function readSearchResponse(value: unknown): SearchResponse {
  if (!isRecord(value) || !isRecord(value.hits)) {
    throw new Error('Elasticsearch returned an invalid response');
  }
  const rawHits = value.hits.hits;
  const total = value.hits.total;
  if (
    !Array.isArray(rawHits) ||
    (typeof total !== 'number' &&
      (!isRecord(total) || typeof total.value !== 'number')) ||
    !isRecord(value.aggregations)
  ) {
    throw new Error('Elasticsearch returned an incomplete search response');
  }
  const hits = rawHits.map((hit: unknown) => {
    if (!isRecord(hit)) {
      throw new Error('Elasticsearch returned an invalid search hit');
    }
    return {
      ...(isRecord(hit._source) ? { _source: hit._source } : {}),
      ...(Array.isArray(hit.sort) ? { sort: hit.sort } : {}),
    };
  });
  return {
    hits: { total: total as number | { value: number }, hits },
    aggregations: value.aggregations,
  };
}

function readSearchItem(value: unknown): SearchPage['items'][number] {
  if (!value || typeof value !== 'object') {
    throw new Error('Elasticsearch returned an invalid product document');
  }
  const source = value as Record<string, unknown>;
  if (
    typeof source.productId !== 'string' ||
    typeof source.name !== 'string' ||
    typeof source.category !== 'string' ||
    typeof source.brand !== 'string' ||
    typeof source.minPrice !== 'number' ||
    typeof source.maxPrice !== 'number' ||
    (source.mainImage !== null && typeof source.mainImage !== 'string')
  ) {
    throw new Error('Elasticsearch returned an invalid product document');
  }
  return {
    productId: source.productId,
    name: source.name,
    category: source.category,
    brand: source.brand,
    mainImage: source.mainImage,
    minPrice: source.minPrice,
    maxPrice: source.maxPrice,
  };
}

function readFacets(value: unknown): SearchPage['facets'] {
  if (!isRecord(value)) {
    throw new Error('Elasticsearch returned no facet aggregations');
  }
  return {
    categories: readBuckets(value.categories),
    brands: readBuckets(value.brands),
    colors: readBuckets(value.colors),
    sizes: readBuckets(value.sizes),
  };
}

function readBuckets(value: unknown): SearchPage['facets']['categories'] {
  if (!isRecord(value) || !Array.isArray(value.buckets)) {
    throw new Error('Elasticsearch returned invalid facet buckets');
  }
  const buckets = value.buckets;
  return buckets.map((bucket: unknown) => {
    if (
      !bucket ||
      typeof bucket !== 'object' ||
      !('key' in bucket) ||
      !('doc_count' in bucket) ||
      typeof bucket.key !== 'string' ||
      typeof bucket.doc_count !== 'number'
    ) {
      throw new Error('Elasticsearch returned an invalid facet');
    }
    return { value: bucket.key, count: bucket.doc_count };
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeSortValues(
  values: readonly unknown[],
): readonly (number | string)[] {
  if (
    values.length !== 2 ||
    (typeof values[0] !== 'number' && typeof values[0] !== 'string') ||
    typeof values[1] !== 'string'
  ) {
    throw new Error('Elasticsearch returned invalid search_after values');
  }
  return [values[0], values[1]];
}
