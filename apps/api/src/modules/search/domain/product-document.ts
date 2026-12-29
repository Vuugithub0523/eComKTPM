export type SearchVariant = Readonly<{
  variantId: string;
  color: string | null;
  size: string | null;
  price: number;
  availableQuantity?: number;
}>;

export type ProductDocument = Readonly<{
  productId: string;
  version: number;
  isActive: boolean;
  name: string;
  category: string;
  brand: string;
  mainImage: string | null;
  minPrice: number;
  maxPrice: number;
  colors: readonly string[];
  sizes: readonly string[];
  variants: readonly SearchVariant[];
}>;
