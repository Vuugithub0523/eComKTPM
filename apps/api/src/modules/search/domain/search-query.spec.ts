import {
  createSearchCursor,
  normalizeSearchRequest,
  parseSearchCursor,
} from './search-query';

describe('Search query normalization and cursors', () => {
  it('normalizes defaults and validates numeric filters', () => {
    expect(normalizeSearchRequest({ q: ' desk ' })).toMatchObject({
      q: 'desk',
      sort: 'relevance',
      limit: 20,
    });
    expect(() =>
      normalizeSearchRequest({ minPrice: 300, maxPrice: 200 }),
    ).toThrow('minPrice cannot be greater than maxPrice');
  });

  it('binds a cursor to filters and sort while allowing a different page size', () => {
    const request = normalizeSearchRequest({
      q: 'desk',
      brand: 'Acme',
      sort: 'price_asc',
      limit: 10,
    });
    const cursor = createSearchCursor(
      request,
      [250, 'product-2'],
      'elasticsearch',
    );

    expect(parseSearchCursor(cursor, { ...request, limit: 50 })).toEqual({
      source: 'elasticsearch',
      after: [250, 'product-2'],
    });
    expect(() =>
      parseSearchCursor(cursor, { ...request, brand: 'Other' }),
    ).toThrow('Cursor does not match this search');
  });
});
