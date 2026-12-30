import { ElasticsearchClient } from './elasticsearch.client';

describe('ElasticsearchClient', () => {
  afterEach(() => jest.restoreAllMocks());

  it('uses case-insensitive exact filters like the PostgreSQL fallback', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            hits: { total: { value: 0 }, hits: [] },
            aggregations: {
              brands: { buckets: [] },
              categories: { buckets: [] },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );
    const client = new ElasticsearchClient('http://elasticsearch:9200');

    await client.search({ brand: 'NIKE', color: 'Blue', size: 'XL' });

    const body = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)) as {
      query: {
        bool: {
          filter: unknown[];
        };
      };
    };
    expect(body.query.bool.filter).toContainEqual({
      term: { brand: { value: 'NIKE', case_insensitive: true } },
    });
    expect(body.query.bool.filter).toContainEqual({
      nested: {
        path: 'variants',
        query: {
          bool: {
            filter: [
              {
                term: {
                  'variants.color': { value: 'Blue', case_insensitive: true },
                },
              },
              {
                term: {
                  'variants.size': { value: 'XL', case_insensitive: true },
                },
              },
            ],
          },
        },
      },
    });
  });
});
