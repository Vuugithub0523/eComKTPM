import { Attribute } from './attribute-pool';
import { InvalidProductError } from './errors';

export type VariantProps = Readonly<{
  id: string;
  sku: string;
  color: Attribute | null;
  size: Attribute | null;
  listPrice: number;
  currency: string;
}>;

export class Variant {
  constructor(private props: VariantProps) {
    Variant.validate(props);
  }

  get id(): string {
    return this.props.id;
  }
  get sku(): string {
    return this.props.sku;
  }
  get color(): Attribute | null {
    return this.props.color;
  }
  get size(): Attribute | null {
    return this.props.size;
  }
  get listPrice(): number {
    return this.props.listPrice;
  }
  get currency(): string {
    return this.props.currency;
  }

  changePrice(listPrice: number): void {
    Variant.validate({ ...this.props, listPrice });
    this.props = { ...this.props, listPrice };
  }

  /** Prototype: copy every attribute, only identity (id, sku) changes. */
  clone(id: string, sku: string): Variant {
    return new Variant({ ...this.props, id, sku });
  }

  private static validate(props: VariantProps): void {
    if (!props.id || !props.sku.trim()) {
      throw new InvalidProductError('Variant requires id and sku');
    }
    if (!Number.isFinite(props.listPrice) || props.listPrice < 0) {
      throw new InvalidProductError(
        `Variant ${props.sku} list price must be a non-negative number`,
      );
    }
    if (!/^[A-Z]{3}$/.test(props.currency)) {
      throw new InvalidProductError('Currency must be an ISO 4217 code');
    }
  }
}
