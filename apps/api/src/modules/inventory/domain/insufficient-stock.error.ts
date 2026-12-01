export class InsufficientStockError extends Error {
  readonly code = 'INSUFFICIENT_STOCK';

  constructor(
    readonly variantId: string,
    readonly requested: number,
    readonly available: number,
  ) {
    super(
      `Insufficient stock for variant ${variantId}: requested ${requested}, available ${available}`,
    );
    this.name = 'InsufficientStockError';
  }
}
