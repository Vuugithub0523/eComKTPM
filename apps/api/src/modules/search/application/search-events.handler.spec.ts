import type { Knex } from 'knex';
import type { DomainEvent } from '../../../shared/events/domain-event';
import {
  SearchEventsHandler,
  type SearchEventOperations,
} from './search-events.handler';

describe('SearchEventsHandler', () => {
  const transaction = {} as Knex.Transaction;
  const search: jest.Mocked<SearchEventOperations> = {
    applyCatalogProduct: jest.fn().mockResolvedValue(undefined),
    applyPriceChange: jest.fn().mockResolvedValue(undefined),
    applyProductDeleted: jest.fn().mockResolvedValue(undefined),
    applyInventoryUpdate: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const event = (
    eventType: string,
    payload: Readonly<Record<string, unknown>>,
  ): DomainEvent => ({
    eventId: 'event-1',
    occurredAt: '2026-01-01T00:00:00.000Z',
    correlationId: 'correlation-1',
    version: 1,
    eventType,
    payload,
  });

  it('projects Catalog product events without requiring private Catalog access', async () => {
    const handler = new SearchEventsHandler(search);
    await handler.handle(
      event('ProductCreated', {
        productId: 'product-1',
        version: 1,
        name: 'Desk',
        category: 'Furniture',
        brand: 'Acme',
        mainImage: null,
        variants: [
          {
            variantId: 'variant-1',
            color: 'Black',
            size: null,
            price: 250,
          },
        ],
      }),
      transaction,
    );

    expect(search.applyCatalogProduct).toHaveBeenCalledWith(
      {
        productId: 'product-1',
        version: 1,
        name: 'Desk',
        category: 'Furniture',
        brand: 'Acme',
        mainImage: null,
        variants: [
          {
            variantId: 'variant-1',
            color: 'Black',
            size: null,
            price: 250,
          },
        ],
      },
      transaction,
    );
  });

  it('projects compatible price and optional inventory events', async () => {
    const handler = new SearchEventsHandler(search);
    await handler.handle(
      event('PriceChanged', {
        productId: 'product-1',
        variantId: 'variant-1',
        version: 2,
        newPrice: 300,
      }),
      transaction,
    );
    await handler.handle(
      event('InventoryUpdated', {
        variantId: 'variant-1',
        version: 4,
        availableQuantity: 8,
      }),
      transaction,
    );

    expect(search.applyPriceChange).toHaveBeenCalledWith(
      {
        productId: 'product-1',
        variantId: 'variant-1',
        version: 2,
        newPrice: 300,
      },
      transaction,
    );
    expect(search.applyInventoryUpdate).toHaveBeenCalledWith(
      {
        variantId: 'variant-1',
        version: 4,
        availableQuantity: 8,
      },
      transaction,
    );
  });

  it('can project a proposed ProductDeleted event without enabling its route', async () => {
    const handler = new SearchEventsHandler(search);
    await handler.handle(
      event('ProductDeleted', {
        productId: 'product-1',
        version: 3,
      }),
      transaction,
    );

    expect(search.applyProductDeleted).toHaveBeenCalledWith(
      { productId: 'product-1', version: 3 },
      transaction,
    );
  });

  it('rejects malformed event payloads instead of acknowledging them', async () => {
    const handler = new SearchEventsHandler(search);
    await expect(
      handler.handle(
        event('PriceChanged', {
          productId: 'product-1',
          variantId: 'variant-1',
          version: 0,
          newPrice: 300,
        }),
        transaction,
      ),
    ).rejects.toThrow('version must be a positive integer');
  });
});
