import { catalogAttributePool } from './attribute-pool';

export type CatalogProductType = 'PRODUCT' | 'BUNDLE';

export type CatalogVariantInput = Readonly<{
  variantId?: string;
  sku: string;
  name: string;
  color?: string | null;
  size?: string | null;
  price: number;
}>;

export type CatalogProductInput = Readonly<{
  name: string;
  description?: string;
  categoryId: string;
  brand: string;
  mainImage?: string;
  variants: readonly CatalogVariantInput[];
}>;

export type CatalogVariant = Readonly<{
  variantId: string;
  sku: string;
  name: string;
  color: string | null;
  size: string | null;
  price: number;
}>;

export type CatalogProduct = Readonly<{
  id: string;
  productType: CatalogProductType;
  name: string;
  description: string | null;
  categoryId: string;
  brand: string;
  mainImage: string | null;
  variants: readonly CatalogVariant[];
  version: number;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}>;

export class InvalidCatalogProductError extends Error {}

export function createProduct(
  id: string,
  input: CatalogProductInput,
  now: Date,
  createId: () => string,
): CatalogProduct {
  const variants = validateVariants(input.variants, createId);
  validateProductFields(input);
  return {
    id,
    productType: 'PRODUCT',
    name: input.name.trim(),
    description: input.description?.trim() || null,
    categoryId: input.categoryId,
    brand: catalogAttributePool.intern('brand', input.brand),
    mainImage: input.mainImage?.trim() || null,
    variants,
    version: 1,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

export function updateProduct(
  current: CatalogProduct,
  input: Partial<CatalogProductInput>,
  now: Date,
  createId: () => string,
): CatalogProduct {
  const variants = input.variants
    ? validateVariants(input.variants, createId, current.variants)
    : current.variants;
  const merged: CatalogProductInput = {
    name: input.name ?? current.name,
    description: input.description ?? current.description ?? undefined,
    categoryId: input.categoryId ?? current.categoryId,
    brand: input.brand ?? current.brand,
    mainImage: input.mainImage ?? current.mainImage ?? undefined,
    variants,
  };
  validateProductFields(merged);
  return {
    ...current,
    name: merged.name.trim(),
    description: merged.description?.trim() || null,
    categoryId: merged.categoryId,
    brand: catalogAttributePool.intern('brand', merged.brand),
    mainImage: merged.mainImage?.trim() || null,
    variants,
    version: current.version + 1,
    updatedAt: now,
  };
}

export function cloneProduct(
  source: CatalogProduct,
  newProductId: string,
  now: Date,
  createId: () => string,
): CatalogProduct {
  if (source.deletedAt) {
    throw new InvalidCatalogProductError(
      'A deleted product cannot be used as a clone prototype',
    );
  }
  const variants = source.variants.map((variant) => {
    const variantId = createId();
    const suffix = `-COPY-${variantId}`;
    return {
      ...variant,
      variantId,
      sku: `${variant.sku.slice(0, 120 - suffix.length)}${suffix}`,
    };
  });
  return {
    ...source,
    id: newProductId,
    version: 1,
    variants,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

function validateProductFields(input: CatalogProductInput): void {
  if (!input.name.trim() || !input.categoryId || !input.brand.trim()) {
    throw new InvalidCatalogProductError(
      'Product name, category, and brand are required',
    );
  }
}

function validateVariants(
  input: readonly CatalogVariantInput[],
  createId: () => string,
  current: readonly CatalogVariant[] = [],
): CatalogVariant[] {
  if (input.length === 0) {
    throw new InvalidCatalogProductError(
      'A product must contain at least one variant',
    );
  }
  const usedSkus = new Set<string>();
  const knownVariantIds = new Set(current.map((variant) => variant.variantId));
  return input.map((variant) => {
    const sku = variant.sku.trim();
    if (
      !sku ||
      !variant.name.trim() ||
      !Number.isFinite(variant.price) ||
      variant.price < 0 ||
      usedSkus.has(sku)
    ) {
      throw new InvalidCatalogProductError(
        'Variants need a unique SKU, name, and a non-negative price',
      );
    }
    if (variant.variantId && !knownVariantIds.has(variant.variantId)) {
      throw new InvalidCatalogProductError(
        `Variant ${variant.variantId} does not belong to this product`,
      );
    }
    usedSkus.add(sku);
    return {
      variantId: variant.variantId ?? createId(),
      sku,
      name: variant.name.trim(),
      color: variant.color
        ? catalogAttributePool.intern('color', variant.color)
        : null,
      size: variant.size
        ? catalogAttributePool.intern('size', variant.size)
        : null,
      price: variant.price,
    };
  });
}

