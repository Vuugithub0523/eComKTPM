export class InvalidPlaceOrderError extends Error {
  readonly code = 'INVALID_PLACE_ORDER';

  constructor(message: string) {
    super(message);
    this.name = 'InvalidPlaceOrderError';
  }
}

export class InvalidPricingQuoteError extends Error {
  readonly code = 'INVALID_PRICING_QUOTE';

  constructor(message: string) {
    super(message);
    this.name = 'InvalidPricingQuoteError';
  }
}
