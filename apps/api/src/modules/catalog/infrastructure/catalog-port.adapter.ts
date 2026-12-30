import { Inject, Injectable } from '@nestjs/common';
import type { CatalogPort, VariantView } from '../index';
import {
  CATALOG_CATEGORY_REPOSITORY,
  CATALOG_PRODUCT_REPOSITORY,
} from '../catalog.tokens';
import type {
  CategoryRepository,
  ProductRepository,
} from '../application/ports/catalog-ports';
import { CategoryTree } from '../domain/category';
import { toProductEventPayload } from '../application/product-events';

@Injectable()
export class CatalogPortAdapter implements CatalogPort {
  constructor(
    @Inject(CATALOG_PRODUCT_REPOSITORY)
    private readonly products: ProductRepository,
    @Inject(CATALOG_CATEGORY_REPOSITORY)
    private readonly categories: CategoryRepository,
  ) {}

  async getVariants(ids: string[]): Promise<VariantView[]> {
    const products = await this.products.findByVariantIds(ids);
    const requested = new Set(ids);
    return products
      .filter((product) => product.snapshot.status === 'ACTIVE')
      .flatMap((product) =>
        product.snapshot.variants
          .filter((variant) => requested.has(variant.id))
          .map((variant) => ({
            variantId: variant.id,
            productId: product.id,
            sku: variant.sku,
            name: product.snapshot.name,
            listPrice: variant.listPrice,
            currency: variant.currency,
          })),
      );
  }

  async listSearchableProducts(cursor: string | null, limit: number) {
    const page = await this.products.listActivePage(cursor, limit);
    return this.toEventPage(page);
  }

  async listProductsForReindex(cursor: string | null, limit: number) {
    const page = await this.products.listPage(cursor, limit);
    return this.toEventPage(page);
  }

  private async toEventPage(
    page: Awaited<ReturnType<ProductRepository['listPage']>>,
  ) {
    const tree = CategoryTree.fromSnapshots(await this.categories.findAll());
    return {
      items: page.items.map((product) => {
        const category = tree.find(product.snapshot.categoryId);
        if (!category) throw new Error(`Product ${product.id} has no category`);
        return toProductEventPayload(product, category.path());
      }),
      nextCursor: page.nextCursor,
    };
  }
}
