import {
  CATALOG_SEED_CATEGORIES,
  CATALOG_SEED_ROOTS,
  CATALOG_SEED_TOTAL,
} from './catalog-seed-data';

describe('catalog demo seed manifest', () => {
  it('contains all four groups, 22 listed child categories and 2,000 products', () => {
    expect(CATALOG_SEED_ROOTS).toHaveLength(4);
    expect(CATALOG_SEED_CATEGORIES).toHaveLength(22);
    expect(CATALOG_SEED_TOTAL).toBe(2_000);
  });
});
