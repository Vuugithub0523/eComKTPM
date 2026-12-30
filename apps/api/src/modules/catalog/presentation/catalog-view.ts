import type { Product } from '../domain/product';
import type { CategorySnapshot } from '../domain/category';

export function productView(product: Product) {
  const snapshot = product.snapshot;
  return {
    id: snapshot.id,
    version: snapshot.version,
    sku: snapshot.sku,
    slug: snapshot.slug,
    name: snapshot.name,
    description: snapshot.description,
    kind: snapshot.kind,
    status: snapshot.status,
    categoryId: snapshot.categoryId,
    brand: snapshot.brand?.value ?? null,
    variants: snapshot.variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      color: variant.color?.value ?? null,
      size: variant.size?.value ?? null,
      listPrice: variant.listPrice,
      currency: variant.currency,
    })),
    components: snapshot.components,
    createdAt: snapshot.createdAt,
    updatedAt: snapshot.updatedAt,
  };
}

export function categoryView(category: CategorySnapshot) {
  return { ...category };
}
