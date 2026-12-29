export type CatalogCategory = Readonly<{
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
}>;

export type CategoryNode = CatalogCategory & {
  children: CategoryNode[];
};

export function buildCategoryTree(
  categories: readonly CatalogCategory[],
): CategoryNode[] {
  const nodes = new Map<string, CategoryNode>(
    categories.map(
      (category) => [category.id, { ...category, children: [] }] as const,
    ),
  );
  const roots: CategoryNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export class InvalidCatalogCategoryError extends Error {}
