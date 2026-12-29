import { Injectable } from '@nestjs/common';
import { CommandHandler, QueryHandler } from '@nestjs/cqrs';
import {
  CalculatePriceQuery,
  CreateVoucherCommand,
  ListVouchersQuery,
  UpdateVoucherCommand,
} from './pricing.commands';
import { PricingService } from './pricing.service';

@Injectable()
@QueryHandler(CalculatePriceQuery)
export class CalculatePriceHandler {
  constructor(private readonly pricing: PricingService) {}

  execute(query: CalculatePriceQuery) {
    return this.pricing.calculate({
      ...query.input,
      reserveVouchers: false,
    });
  }
}

@Injectable()
@QueryHandler(ListVouchersQuery)
export class ListVouchersHandler {
  constructor(private readonly pricing: PricingService) {}

  execute() {
    return this.pricing.listVouchers();
  }
}

@Injectable()
@CommandHandler(CreateVoucherCommand)
export class CreateVoucherHandler {
  constructor(private readonly pricing: PricingService) {}

  execute(command: CreateVoucherCommand): Promise<void> {
    return this.pricing.createVoucher(command.voucher);
  }
}

@Injectable()
@CommandHandler(UpdateVoucherCommand)
export class UpdateVoucherHandler {
  constructor(private readonly pricing: PricingService) {}

  execute(command: UpdateVoucherCommand): Promise<void> {
    return this.pricing.updateVoucher(command.code, command.changes);
  }
}
