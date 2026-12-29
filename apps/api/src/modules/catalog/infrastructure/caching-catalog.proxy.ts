import type { RedisClientType } from 'redis';
import type { StructuredLogger } from '../../../shared/logger/structured-logger';
import type {
  CatalogPort,
  CatalogVariantCache,
  VariantView,
} from '../application/catalog.ports';

type CatalogCacheClient = Pick<RedisClientType, 'get' | 'set' | 'del'>;

export class CachingCatalogProxy implements CatalogPort, CatalogVariantCache {
  constructor(
    private readonly catalog: CatalogPort,
    private readonly redis: CatalogCacheClient,
    private readonly logger: Pick<StructuredLogger, 'warn'>,
    private readonly ttlSeconds: number,
  ) {
    if (!Number.isSafeInteger(ttlSeconds) || ttlSeconds < 1) {
      throw new Error('Catalog cache TTL must be a positive safe integer');
    }
  }

  async getVariants(ids: string[]): Promise<VariantView[]> {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length === 0) {
      return [];
    }

    let cachedEntries: { id: string; value: string | null }[];
    try {
      cachedEntries = await Promise.all(
        uniqueIds.map(async (id) => ({
          id,
          value: await this.redis.get(this.cacheKey(id)),
        })),
      );
    } catch (error) {
      this.logger.warn(
        'Catalog Redis read failed; querying the repository directly',
        error,
      );
      return this.catalog.getVariants(uniqueIds);
    }

    const variants = new Map<string, VariantView>();
    const misses: string[] = [];
    for (const { id, value } of cachedEntries) {
      if (value === null) {
        misses.push(id);
        continue;
      }

      const variant = parseCachedVariant(value, id);
      if (variant) {
        variants.set(id, variant);
        continue;
      }

      this.logger.warn(`Ignoring malformed Catalog cache entry for ${id}`);
      try {
        await this.redis.del(this.cacheKey(id));
      } catch (error) {
        this.logger.warn(
          `Unable to remove malformed Catalog cache entry`,
          error,
        );
      }
      misses.push(id);
    }

    const fetched = await this.catalog.getVariants(misses);
    for (const variant of fetched) {
      variants.set(variant.variantId, variant);
    }

    await Promise.all(
      fetched.map(async (variant) => {
        try {
          await this.redis.set(
            this.cacheKey(variant.variantId),
            JSON.stringify(variant),
            { EX: this.ttlSeconds },
          );
        } catch (error) {
          this.logger.warn(
            `Catalog Redis write failed for variant ${variant.variantId}`,
            error,
          );
        }
      }),
    );

    return uniqueIds.flatMap((id) => {
      const variant = variants.get(id);
      return variant ? [variant] : [];
    });
  }

  async invalidateVariantIds(ids: readonly string[]): Promise<void> {
    await Promise.all(
      [...new Set(ids)].map(async (id) => {
        try {
          await this.redis.del(this.cacheKey(id));
        } catch (error) {
          this.logger.warn(
            `Catalog Redis invalidation failed for variant ${id}`,
            error,
          );
        }
      }),
    );
  }

  private cacheKey(variantId: string): string {
    return `catalog:variant:${variantId}`;
  }
}

function parseCachedVariant(
  value: string,
  expectedId: string,
): VariantView | undefined {
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !('variantId' in parsed) ||
      !('productId' in parsed) ||
      !('sku' in parsed) ||
      !('name' in parsed) ||
      !('price' in parsed) ||
      parsed.variantId !== expectedId ||
      typeof parsed.productId !== 'string' ||
      typeof parsed.sku !== 'string' ||
      typeof parsed.name !== 'string' ||
      typeof parsed.price !== 'number' ||
      !Number.isFinite(parsed.price)
    ) {
      return undefined;
    }
    return {
      variantId: expectedId,
      productId: parsed.productId,
      sku: parsed.sku,
      name: parsed.name,
      price: parsed.price,
    };
  } catch {
    return undefined;
  }
}
