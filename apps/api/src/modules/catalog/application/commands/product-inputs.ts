import type { AttributePool } from '../../domain/attribute-pool';
import type {
  BundleComponent,
  ProductKind,
  ProductStatus,
} from '../../domain/product';

export type VariantInput = Readonly<{
  sku: string;
  color?: string | null;
  size?: string | null;
  listPrice: number;
  currency?: string;
}>;

export type CreateProductInput = Readonly<{
  sku: string;
  slug: string;
  name: string;
  description?: string;
  kind?: ProductKind;
  status?: ProductStatus;
  categoryId: string;
  brand?: string | null;
  variants: readonly VariantInput[];
  components?: readonly BundleComponent[];
}>;

export type UpdateProductInput = Readonly<{
  expectedVersion: number;
  name?: string;
  slug?: string;
  description?: string;
  status?: ProductStatus;
  categoryId?: string;
  brand?: string | null;
  components?: readonly BundleComponent[];
}>;

export type CloneProductInput = Readonly<{
  sku: string;
  slug: string;
  name: string;
}>;

export type CommandContext = Readonly<{ correlationId?: string }>;

export const DEFAULT_CURRENCY = 'VND';

export function attributeOrNull(
  pool: AttributePool,
  kind: 'color' | 'size' | 'brand',
  value: string | null | undefined,
) {
  return value && value.trim() ? pool.get(kind, value) : null;
}
