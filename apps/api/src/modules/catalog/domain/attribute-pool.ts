export type CatalogAttributeType = 'brand' | 'color' | 'size';

export class AttributePool {
  private readonly values = new Map<string, string>();

  constructor(private readonly capacity = 10_000) {
    if (!Number.isSafeInteger(capacity) || capacity < 1) {
      throw new Error('AttributePool capacity must be a positive integer');
    }
  }

  intern(type: CatalogAttributeType, value: string): string {
    const normalized = value.trim();
    if (!normalized) {
      return normalized;
    }
    const key = `${type}:${normalized}`;
    const existing = this.values.get(key);
    if (existing) {
      return existing;
    }
    if (this.values.size < this.capacity) {
      this.values.set(key, normalized);
    }
    return normalized;
  }
}

export const catalogAttributePool = new AttributePool();
