import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import type { DomainEvent } from '../../../shared/events/domain-event';
import type {
  CatalogProductProjection,
  SearchRepository,
} from './search.repository';
import { SEARCH_REPOSITORY } from './search.tokens';

export type SearchEventOperations = Pick<
  SearchRepository,
  | 'applyCatalogProduct'
  | 'applyPriceChange'
  | 'applyProductDeleted'
  | 'applyInventoryUpdate'
>;

@Injectable()
export class SearchEventsHandler {
  constructor(
    @Inject(SEARCH_REPOSITORY)
    private readonly search: SearchEventOperations,
  ) {}

  async handle(
    event: DomainEvent,
    transaction: Knex.Transaction,
  ): Promise<void> {
    if (
      event.eventType === 'ProductCreated' ||
      event.eventType === 'ProductUpdated'
    ) {
      await this.search.applyCatalogProduct(
        readProductProjection(event.payload),
        transaction,
      );
      return;
    }

    if (event.eventType === 'PriceChanged') {
      await this.search.applyPriceChange(
        {
          productId: requiredString(event.payload, 'productId'),
          variantId: requiredString(event.payload, 'variantId'),
          version: requiredPositiveInteger(event.payload, 'version'),
          newPrice: requiredNonNegativeNumber(event.payload, 'newPrice'),
        },
        transaction,
      );
      return;
    }

    if (event.eventType === 'ProductDeleted') {
      await this.search.applyProductDeleted(
        {
          productId: requiredString(event.payload, 'productId'),
          version: requiredPositiveInteger(event.payload, 'version'),
        },
        transaction,
      );
      return;
    }

    if (event.eventType === 'InventoryUpdated') {
      await this.search.applyInventoryUpdate(
        {
          variantId: requiredString(event.payload, 'variantId'),
          version: requiredPositiveInteger(event.payload, 'version'),
          availableQuantity: requiredNonNegativeInteger(
            event.payload,
            'availableQuantity',
          ),
        },
        transaction,
      );
    }
  }
}

function readProductProjection(
  payload: Readonly<Record<string, unknown>>,
): CatalogProductProjection {
  const rawVariants = payload.variants;
  if (!Array.isArray(rawVariants) || rawVariants.length === 0) {
    throw new Error('Product event variants must be a non-empty array');
  }
  return {
    productId: requiredString(payload, 'productId'),
    version: requiredPositiveInteger(payload, 'version'),
    name: requiredString(payload, 'name'),
    category: requiredString(payload, 'category'),
    brand: requiredString(payload, 'brand'),
    mainImage: nullableString(payload, 'mainImage'),
    variants: rawVariants.map((raw) => {
      if (!raw || typeof raw !== 'object') {
        throw new Error('Product event contains an invalid variant');
      }
      const variant = raw as Readonly<Record<string, unknown>>;
      return {
        variantId: requiredString(variant, 'variantId'),
        color: nullableString(variant, 'color'),
        size: nullableString(variant, 'size'),
        price: requiredNonNegativeNumber(variant, 'price'),
      };
    }),
  };
}

function requiredString(
  payload: Readonly<Record<string, unknown>>,
  key: string,
): string {
  const value = payload[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Event payload field ${key} is required`);
  }
  return value;
}

function nullableString(
  payload: Readonly<Record<string, unknown>>,
  key: string,
): string | null {
  const value = payload[key];
  if (value !== null && typeof value !== 'string') {
    throw new Error(`Event payload field ${key} must be a string or null`);
  }
  return value;
}

function requiredPositiveInteger(
  payload: Readonly<Record<string, unknown>>,
  key: string,
): number {
  const value = payload[key];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    throw new Error(`Event payload field ${key} must be a positive integer`);
  }
  return value;
}

function requiredNonNegativeNumber(
  payload: Readonly<Record<string, unknown>>,
  key: string,
): number {
  const value = payload[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`Event payload field ${key} must be a non-negative number`);
  }
  return value;
}

function requiredNonNegativeInteger(
  payload: Readonly<Record<string, unknown>>,
  key: string,
): number {
  const value = payload[key];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(
      `Event payload field ${key} must be a non-negative integer`,
    );
  }
  return value;
}
