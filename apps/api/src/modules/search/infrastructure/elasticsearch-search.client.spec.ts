import { ElasticsearchSearchClient } from './elasticsearch-search.client';
import { normalizeSearchRequest } from '../domain/search-query';

describe('ElasticsearchSearchClient', () => {
  it('sends filters, facets, cursor sorting, and returns a next cursor', async () => {
    let requestBody: Record<string, unknown> | undefined;
    const fetcher: typeof fetch = async (_input, init) => {
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          hits: {
            total: { value: 2 },
            hits: [
              {
                _source: {
                  productId: 'product-1',
                  name: 'Desk',
                  category: 'Furniture',
                  brand: 'Acme',
                  mainImage: null,
                  minPrice: 100,
                  maxPrice: 200,
                },
                sort: [100, 'product-1'],
              },
              {
                _source: {
                  productId: 'product-2',
                  name: 'Desk 2',
                  category: 'Furniture',
                  brand: 'Acme',
                  mainImage: null,
                  minPrice: 150,
                  maxPrice: 250,
                },
                sort: [150, 'product-2'],
              },
            ],
          },
          aggregations: {
            categories: { buckets: [{ key: 'Furniture', doc_count: 2 }] },
            brands: { buckets: [] },
            colors: { buckets: [] },
            sizes: { buckets: [] },
          },
        }),
        { status: 200 },
      );
    };
    const client = new ElasticsearchSearchClient(
      'http://localhost:9200',
      'products-v1',
      1_000,
      fetcher,
    );

    const result = await client.search(
      normalizeSearchRequest({
        brand: 'Acme',
        color: 'Black',
        minPrice: 50,
        maxPrice: 80,
        sort: 'price_asc',
        limit: 1,
      }),
      undefined,
    );

    expect(result.items).toHaveLength(1);
    expect(result.total).toBe(2);
    expect(result.nextAfter).toEqual([100, 'product-1']);
    expect(result.facets.categories).toEqual([
      { value: 'Furniture', count: 2 },
    ]);
    expect(JSON.stringify(requestBody)).toContain('"brand":"Acme"');
    expect(JSON.stringify(requestBody)).toContain('"variants.color":"Black"');
    expect(JSON.stringify(requestBody)).toContain(
      '"variants.price":{"gte":50}',
    );
    expect(JSON.stringify(requestBody)).toContain(
      '"variants.price":{"lte":80}',
    );
    expect(JSON.stringify(requestBody)).toContain('"minPrice":"asc"');
  });

  it('rejects malformed success responses instead of returning empty results', async () => {
    const fetcher: typeof fetch = async () =>
      new Response(JSON.stringify({ hits: { total: 0, hits: [] } }), {
        status: 200,
      });
    const client = new ElasticsearchSearchClient(
      'http://localhost:9200',
      'products-v1',
      1_000,
      fetcher,
    );

    await expect(
      client.search(normalizeSearchRequest({}), undefined),
    ).rejects.toThrow('incomplete search response');
  });
});
