/**
 * Flyweight: variant attributes (color, size, brand) are shared value objects.
 * Thousands of variants reference the same immutable instance instead of
 * carrying their own copies.
 */
export type AttributeKind = 'color' | 'size' | 'brand';

export class Attribute {
  private constructor(
    readonly kind: AttributeKind,
    readonly value: string,
  ) {
    Object.freeze(this);
  }

  static create(kind: AttributeKind, value: string): Attribute {
    return new Attribute(kind, value);
  }

  equals(other: Attribute): boolean {
    return (
      this === other || (this.kind === other.kind && this.value === other.value)
    );
  }
}

export class AttributePool {
  private readonly pool = new Map<string, Attribute>();

  get(kind: AttributeKind, rawValue: string): Attribute {
    const value = AttributePool.normalize(rawValue);
    const key = `${kind}:${value}`;
    const existing = this.pool.get(key);
    if (existing) {
      return existing;
    }
    const created = Attribute.create(kind, value);
    this.pool.set(key, created);
    return created;
  }

  get size(): number {
    return this.pool.size;
  }

  private static normalize(value: string): string {
    return value.trim().replace(/\s+/g, ' ');
  }
}
