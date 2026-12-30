import { randomUUID } from 'node:crypto';
import { CategoryTree, type CategorySnapshot } from '../../domain/category';
import {
  CategoryNotEmptyError,
  CategoryNotFoundError,
  DuplicateCategorySlugError,
  InvalidCategoryError,
} from '../../domain/errors';
import type {
  CatalogUnitOfWork,
  CategoryRepository,
  Clock,
} from '../ports/catalog-ports';

export type CategoryInput = Readonly<{
  parentId: string | null;
  slug: string;
  name: string;
  sortOrder?: number;
}>;

export class CategoryCommandService<TTransaction> {
  constructor(
    private readonly categories: CategoryRepository<TTransaction>,
    private readonly unitOfWork: CatalogUnitOfWork<TTransaction>,
    private readonly clock: Clock,
    private readonly createId: () => string = randomUUID,
  ) {}

  async create(input: CategoryInput): Promise<CategorySnapshot> {
    const category = this.normalize({ ...input, id: this.createId() });
    await this.assertValidTree(category);
    await this.unitOfWork.execute(async (transaction) => {
      if (await this.categories.slugExists(category.slug)) {
        throw new DuplicateCategorySlugError(category.slug);
      }
      await this.categories.insert(category, transaction);
    });
    return category;
  }

  async update(id: string, input: CategoryInput): Promise<CategorySnapshot> {
    const current = await this.categories.findById(id);
    if (!current) {
      throw new CategoryNotFoundError(id);
    }
    const category = this.normalize({ ...input, id });
    await this.assertValidTree(category);
    await this.unitOfWork.execute(async (transaction) => {
      if (await this.categories.slugExists(category.slug, id)) {
        throw new DuplicateCategorySlugError(category.slug);
      }
      await this.categories.update(category, transaction);
    });
    return category;
  }

  async delete(id: string): Promise<void> {
    const current = await this.categories.findById(id);
    if (!current) {
      throw new CategoryNotFoundError(id);
    }
    if (
      (await this.categories.countChildren(id)) > 0 ||
      (await this.categories.countProducts(id)) > 0
    ) {
      throw new CategoryNotEmptyError(id);
    }
    await this.unitOfWork.execute((transaction) =>
      this.categories.delete(id, transaction),
    );
  }

  private async assertValidTree(candidate: CategorySnapshot): Promise<void> {
    const snapshots = (await this.categories.findAll()).filter(
      (category) => category.id !== candidate.id,
    );
    if (await this.categories.slugExists(candidate.slug, candidate.id)) {
      throw new DuplicateCategorySlugError(candidate.slug);
    }
    CategoryTree.fromSnapshots([...snapshots, candidate]);
  }

  private normalize(
    input: Omit<CategorySnapshot, 'sortOrder'> & { sortOrder?: number },
  ): CategorySnapshot {
    const slug = input.slug.trim().toLowerCase();
    const name = input.name.trim();
    const sortOrder = input.sortOrder ?? 0;
    if (
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
      name.length === 0 ||
      !Number.isInteger(sortOrder)
    ) {
      throw new InvalidCategoryError(
        'Category requires a kebab-case slug, name and integer sortOrder',
      );
    }
    return {
      id: input.id,
      parentId: input.parentId,
      slug,
      name,
      sortOrder,
    };
  }
}
