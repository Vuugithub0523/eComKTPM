import { buildCategoryTree } from './category-node';

describe('CategoryNode composite', () => {
  it('builds a hierarchy while retaining independent root categories', () => {
    const tree = buildCategoryTree([
      { id: 'root', name: 'Clothing', slug: 'clothing', parentId: null },
      { id: 'child', name: 'Shirts', slug: 'shirts', parentId: 'root' },
      { id: 'other', name: 'Shoes', slug: 'shoes', parentId: null },
    ]);

    expect(tree).toEqual([
      {
        id: 'root',
        name: 'Clothing',
        slug: 'clothing',
        parentId: null,
        children: [
          {
            id: 'child',
            name: 'Shirts',
            slug: 'shirts',
            parentId: 'root',
            children: [],
          },
        ],
      },
      {
        id: 'other',
        name: 'Shoes',
        slug: 'shoes',
        parentId: null,
        children: [],
      },
    ]);
  });
});
