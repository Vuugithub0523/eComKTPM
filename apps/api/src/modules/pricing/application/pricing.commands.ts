import type { VoucherRule } from './pricing.policy';

export class CalculatePriceQuery {
  constructor(
    readonly input: {
      userId: string;
      items: { variantId: string; qty: number }[];
      voucherCodes?: string[];
      distanceKm?: number;
    },
  ) {}
}

export class ListVouchersQuery {}

export class CreateVoucherCommand {
  constructor(readonly voucher: VoucherRule) {}
}

export class UpdateVoucherCommand {
  constructor(
    readonly code: string,
    readonly changes: Partial<Omit<VoucherRule, 'code'>>,
  ) {}
}
