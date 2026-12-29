import type { PricingPolicy } from '../application/pricing.policy';
import type { ShippingPort, ShippingQuote } from '../application/pricing.ports';
import { InvalidPricingInputError } from '../application/pricing.errors';

export class ConfiguredShippingPort implements ShippingPort {
  constructor(private readonly shipping: PricingPolicy['shipping']) {}

  async quote(input: {
    merchandiseTotal: number;
    distanceKm?: number;
  }): Promise<ShippingQuote> {
    if (
      !Number.isFinite(input.merchandiseTotal) ||
      input.merchandiseTotal < 0 ||
      (input.distanceKm !== undefined &&
        (!Number.isFinite(input.distanceKm) || input.distanceKm < 0))
    ) {
      throw new InvalidPricingInputError(
        'Shipping quote inputs must be non-negative numbers',
      );
    }
    const distanceKm = input.distanceKm ?? this.shipping.defaultDistanceKm;
    const fee =
      input.merchandiseTotal >= this.shipping.freeShippingThreshold
        ? 0
        : Math.round(
            this.shipping.baseFee + this.shipping.feePerKm * distanceKm,
          );
    if (!Number.isSafeInteger(fee)) {
      throw new InvalidPricingInputError(
        'Shipping fee exceeds the supported range',
      );
    }
    return { fee, distanceKm };
  }
}
