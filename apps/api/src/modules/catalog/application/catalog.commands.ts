import type {
  CatalogProductInput,
  CatalogVariantInput,
} from '../domain/product';
import type { BundleComponentInput } from '../domain/bundle';

export class CreateProductCommand {
  constructor(
    readonly input: CatalogProductInput,
    readonly correlationId?: string,
  ) {}
}

export class CloneProductCommand {
  constructor(
    readonly productId: string,
    readonly correlationId?: string,
  ) {}
}

export class CreateBundleCommand {
  constructor(
    readonly product: CatalogProductInput,
    readonly components: readonly BundleComponentInput[],
    readonly correlationId?: string,
  ) {}
}

export class UpdateProductCommand {
  constructor(
    readonly productId: string,
    readonly input: Partial<CatalogProductInput>,
    readonly correlationId?: string,
  ) {}
}

export class DeleteProductCommand {
  constructor(
    readonly productId: string,
    readonly correlationId?: string,
  ) {}
}

export class CreateCategoryCommand {
  constructor(
    readonly name: string,
    readonly slug: string,
    readonly parentId?: string,
  ) {}
}

export class UpdateCategoryCommand {
  constructor(
    readonly categoryId: string,
    readonly name?: string,
    readonly slug?: string,
    readonly parentId?: string | null,
  ) {}
}

export class DeleteCategoryCommand {
  constructor(readonly categoryId: string) {}
}

export class GetProductQuery {
  constructor(readonly productId: string) {}
}

export class GetBundleQuery {
  constructor(readonly productId: string) {}
}

export class ListProductsQuery {
  constructor(
    readonly categoryId?: string,
    readonly limit = 50,
    readonly offset = 0,
  ) {}
}

export class ListCategoriesQuery {}

export type { CatalogVariantInput };
