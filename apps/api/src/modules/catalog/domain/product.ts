import type { Attribute } from './attribute-pool';
import { InvalidProductError } from './errors';
import type { Variant } from './variant';

export type ProductKind = 'SIMPLE' | 'BUNDLE';
export type ProductStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

export type BundleComponent = Readonly<{
  variantId: string;
  quantity: number;
}>;

export type ProductProps = Readonly<{
  id: string;
  version: number;
  sku: string;
  slug: string;
  name: string;
  description: string;
  kind: ProductKind;
  status: ProductStatus;
  categoryId: string;
  brand: Attribute | null;
  variants: readonly Variant[];
  components: readonly BundleComponent[];
  createdAt: string;
  updatedAt: string;
}>;

export type ProductDetails = Readonly<{
  name: string;
  slug: string;
  description: string;
  categoryId: string;
  brand: Attribute | null;
  status: ProductStatus;
}>;

export type CloneIdentity = Readonly<{
  productId: string;
  sku: string;
  slug: string;
  name: string;
  variantIdentity: (sourceVariantId: string) => { id: string; sku: string };
}>;

/**
 * Aggregate root for the catalog write model. `version` increases on every
 * mutation and is carried on ProductCreated/ProductUpdated so read models can
 * drop stale events. A BUNDLE product (Composite) is treated like any other
 * product but is composed of external variants (`components`).
 */
export class Product {
  private constructor(private props: ProductProps) {}

  static create(
    input: Omit<ProductProps, 'version' | 'createdAt' | 'updatedAt'> & {
      now: string;
    },
  ): Product {
    const { now, ...rest } = input;
    const product = new Product({
      ...rest,
      version: 1,
      createdAt: now,
      updatedAt: now,
    });
    product.assertInvariants();
    return product;
  }

  static rehydrate(props: ProductProps): Product {
    return new Product(props);
  }

  get id(): string {
    return this.props.id;
  }
  get version(): number {
    return this.props.version;
  }
  get snapshot(): ProductProps {
    return this.props;
  }

  findVariant(variantId: string): Variant | undefined {
    return this.props.variants.find((variant) => variant.id === variantId);
  }

  updateDetails(details: Partial<ProductDetails>, now: string): void {
    this.mutate({ ...this.props, ...details }, now);
  }

  addVariant(variant: Variant, now: string): void {
    this.mutate(
      { ...this.props, variants: [...this.props.variants, variant] },
      now,
    );
  }

  removeVariant(variantId: string, now: string): void {
    const variants = this.props.variants.filter((v) => v.id !== variantId);
    if (variants.length === this.props.variants.length) {
      throw new InvalidProductError(`Variant ${variantId} not found`);
    }
    this.mutate({ ...this.props, variants }, now);
  }

  /** Returns the previous list price so the caller can emit PriceChanged. */
  changeVariantPrice(
    variantId: string,
    listPrice: number,
    now: string,
  ): number {
    const variant = this.findVariant(variantId);
    if (!variant) {
      throw new InvalidProductError(`Variant ${variantId} not found`);
    }
    const oldPrice = variant.listPrice;
    variant.changePrice(listPrice);
    this.mutate(this.props, now);
    return oldPrice;
  }

  replaceComponents(components: readonly BundleComponent[], now: string): void {
    this.mutate({ ...this.props, components }, now);
  }

  /**
   * Prototype: deep copy with fresh identity. The copy starts as DRAFT at
   * version 1 so an admin can adjust before publishing.
   */
  clone(identity: CloneIdentity, now: string): Product {
    const variants = this.props.variants.map((variant) => {
      const next = identity.variantIdentity(variant.id);
      return variant.clone(next.id, next.sku);
    });
    return Product.create({
      id: identity.productId,
      sku: identity.sku,
      slug: identity.slug,
      name: identity.name,
      description: this.props.description,
      kind: this.props.kind,
      status: 'DRAFT',
      categoryId: this.props.categoryId,
      brand: this.props.brand,
      variants,
      components: [...this.props.components],
      now,
    });
  }

  private mutate(next: ProductProps, now: string): void {
    const candidate = new Product({
      ...next,
      version: this.props.version + 1,
      updatedAt: now,
    });
    candidate.assertInvariants();
    this.props = candidate.props;
  }

  private assertInvariants(): void {
    const p = this.props;
    if (!p.id || !p.sku.trim() || !p.name.trim() || !p.slug.trim()) {
      throw new InvalidProductError('Product requires id, sku, slug and name');
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug)) {
      throw new InvalidProductError(`Slug ${p.slug} must be kebab-case`);
    }
    if (!p.categoryId) {
      throw new InvalidProductError('Product must belong to a category');
    }
    if (p.variants.length === 0) {
      throw new InvalidProductError('Product needs at least one variant');
    }
    const skus = new Set<string>();
    const ids = new Set<string>();
    for (const variant of p.variants) {
      if (skus.has(variant.sku) || ids.has(variant.id)) {
        throw new InvalidProductError(
          `Variant ${variant.sku} is duplicated inside product ${p.sku}`,
        );
      }
      skus.add(variant.sku);
      ids.add(variant.id);
      if (variant.currency !== p.variants[0]?.currency) {
        throw new InvalidProductError('All variants must share one currency');
      }
    }
    if (skus.has(p.sku)) {
      throw new InvalidProductError(
        `Product SKU ${p.sku} cannot also be used by one of its variants`,
      );
    }
    if (p.kind === 'BUNDLE') {
      if (p.components.length === 0) {
        throw new InvalidProductError('Bundle needs at least one component');
      }
      const seen = new Set<string>();
      for (const component of p.components) {
        if (
          !Number.isInteger(component.quantity) ||
          component.quantity <= 0 ||
          seen.has(component.variantId) ||
          ids.has(component.variantId)
        ) {
          throw new InvalidProductError(
            'Bundle components must be unique external variants with positive quantities',
          );
        }
        seen.add(component.variantId);
      }
    } else if (p.components.length > 0) {
      throw new InvalidProductError('Only bundles may have components');
    }
  }
}
