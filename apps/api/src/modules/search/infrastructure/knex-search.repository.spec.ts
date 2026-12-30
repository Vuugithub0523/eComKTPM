import { buildVariantPredicate } from './knex-search.repository';

describe('Search PostgreSQL variant filters', () => {
  it('requires color and size to match the same variant', () => {
    expect(buildVariantPredicate({ color: 'Blue', size: 'XL' })).toEqual({
      sql: "LOWER(v->>'color') = LOWER(?) AND LOWER(v->>'size') = LOWER(?)",
      bindings: ['Blue', 'XL'],
    });
  });

  it('omits the JSON predicate when no variant filter is selected', () => {
    expect(buildVariantPredicate({ query: 'shirt' })).toBeNull();
  });
});
