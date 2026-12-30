import { InvalidCategoryError } from './errors';

export type CategorySnapshot = Readonly<{
  id: string;
  parentId: string | null;
  slug: string;
  name: string;
  sortOrder: number;
}>;

/**
 * Composite: a category tree node. Leaves and branches are the same type and
 * can both answer `path()` and `descendantIds()`.
 */
export class CategoryNode {
  private readonly children: CategoryNode[] = [];
  private parent: CategoryNode | null = null;

  constructor(readonly snapshot: CategorySnapshot) {}

  get id(): string {
    return this.snapshot.id;
  }

  add(child: CategoryNode): void {
    if (child === this || child.contains(this)) {
      throw new InvalidCategoryError(
        `Category ${child.id} cannot be a descendant of itself`,
      );
    }
    child.parent = this;
    this.children.push(child);
    this.children.sort(
      (a, b) =>
        a.snapshot.sortOrder - b.snapshot.sortOrder ||
        a.snapshot.name.localeCompare(b.snapshot.name),
    );
  }

  contains(node: CategoryNode): boolean {
    return this.children.some(
      (child) => child === node || child.contains(node),
    );
  }

  getChildren(): readonly CategoryNode[] {
    return this.children;
  }

  /** IDs from the root down to this node, inclusive. */
  path(): string[] {
    return this.parent ? [...this.parent.path(), this.id] : [this.id];
  }

  /** This node plus every descendant; used to resolve "search in category". */
  descendantIds(): string[] {
    return [
      this.id,
      ...this.children.flatMap((child) => child.descendantIds()),
    ];
  }

  toTree(): CategoryTreeView {
    return {
      ...this.snapshot,
      children: this.children.map((child) => child.toTree()),
    };
  }
}

export type CategoryTreeView = CategorySnapshot & {
  readonly children: readonly CategoryTreeView[];
};

export class CategoryTree {
  private readonly nodes = new Map<string, CategoryNode>();
  private readonly roots: CategoryNode[] = [];

  static fromSnapshots(snapshots: readonly CategorySnapshot[]): CategoryTree {
    const tree = new CategoryTree();
    for (const snapshot of snapshots) {
      if (tree.nodes.has(snapshot.id)) {
        throw new InvalidCategoryError(`Category ${snapshot.id} is duplicated`);
      }
      if (!snapshot.id || !snapshot.slug.trim() || !snapshot.name.trim()) {
        throw new InvalidCategoryError('Category requires id, slug and name');
      }
      tree.nodes.set(snapshot.id, new CategoryNode(snapshot));
    }
    for (const node of tree.nodes.values()) {
      const parentId = node.snapshot.parentId;
      if (parentId === null) {
        tree.roots.push(node);
        continue;
      }
      const parent = tree.nodes.get(parentId);
      if (!parent) {
        throw new InvalidCategoryError(
          `Category ${node.id} references missing parent ${parentId}`,
        );
      }
      parent.add(node);
    }
    tree.roots.sort((a, b) => a.snapshot.sortOrder - b.snapshot.sortOrder);
    return tree;
  }

  find(id: string): CategoryNode | undefined {
    return this.nodes.get(id);
  }

  getRoots(): readonly CategoryNode[] {
    return this.roots;
  }

  toTree(): CategoryTreeView[] {
    return this.roots.map((root) => root.toTree());
  }
}
