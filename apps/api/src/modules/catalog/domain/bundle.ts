import type { VariantView } from '../application/catalog.ports';
import type { CatalogProduct } from './product';

export type BundleComponentInput = Readonly<{
  variantId: string;
  quantity: number;
}>;

export type BundleComponent = Readonly<{
  variantId: string;
  productId: string;
  quantity: number;
}>;

export type CatalogBundle = Readonly<{
  product: CatalogProduct;
  components: readonly BundleComponent[];
}>;

export class InvalidCatalogBundleError extends Error {}

export function createBundle(
  product: CatalogProduct,
  inputs: readonly BundleComponentInput[],
  availableVariants: readonly VariantView[],
): CatalogBundle {
  if (product.variants.length !== 1) {
    throw new InvalidCatalogBundleError(
      'A bundle product must have exactly one sellable variant',
    );
  }
  if (inputs.length < 2) {
    throw new InvalidCatalogBundleError(
      'A bundle must contain at least two distinct variants',
    );
  }
  const variantsById = new Map(
    availableVariants.map((variant) => [variant.variantId, variant]),
  );
  const usedVariants = new Set<string>();
  const components = inputs.map((input) => {
    if (
      !input.variantId ||
      !Number.isSafeInteger(input.quantity) ||
      input.quantity < 1 ||
      usedVariants.has(input.variantId)
    ) {
      throw new InvalidCatalogBundleError(
        'Bundle components need distinct variants and positive integer quantities',
      );
    }
    const variant = variantsById.get(input.variantId);
    if (!variant) {
      throw new InvalidCatalogBundleError(
        `Variant ${input.variantId} is not available in Catalog`,
      );
    }
    usedVariants.add(input.variantId);
    return {
      variantId: variant.variantId,
      productId: variant.productId,
      quantity: input.quantity,
    };
  });
  return {
    product: { ...product, productType: 'BUNDLE' },
    components,
  };
}
