import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Put,
  UseGuards,
} from '@nestjs/common';
import { AuthenticationGuard } from '../../../shared/auth/authentication.guard';
import { RequirePermissions } from '../../../shared/auth/require-permissions.decorator';
import type { ShippingZone } from '../index';
import type { ShippingWeightSurchargeRule } from '../domain/pricing-policy';
import type { KnexPricingPolicyRepository } from '../infrastructure/knex-pricing-policy.repository';
import { PRICING_POLICY_REPOSITORY } from '../pricing.tokens';

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new BadRequestException('Body must be an object');
  return value as Record<string, unknown>;
}

function finite(value: unknown, name: string, minimum = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum)
    throw new BadRequestException(`${name} must be a number >= ${minimum}`);
  return value;
}

function tier(value: unknown): 0 | 1 | 2 | 3 {
  if (value !== 0 && value !== 1 && value !== 2 && value !== 3)
    throw new BadRequestException('tier must be 0, 1, 2 or 3');
  return value;
}

function zone(value: string): ShippingZone {
  if (!['Z1', 'Z2', 'Z3', 'Z4', 'Z5'].includes(value))
    throw new BadRequestException('zone must be Z1, Z2, Z3, Z4 or Z5');
  return value as ShippingZone;
}

@Controller('admin/pricing')
@UseGuards(AuthenticationGuard)
@RequirePermissions('pricing:write')
export class PricingAdminController {
  constructor(
    @Inject(PRICING_POLICY_REPOSITORY)
    private readonly policies: KnexPricingPolicyRepository,
  ) {}

  @Get('voucher-entitlements')
  listVoucherEntitlements() {
    return this.policies.listVoucherEntitlements();
  }

  @Put('voucher-entitlements/:tier/:category')
  async saveVoucherEntitlement(
    @Param('tier') rawTier: string,
    @Param('category') rawCategory: string,
    @Body() body: unknown,
  ) {
    const level = tier(Number(rawTier));
    if (rawCategory !== 'SHIPPING' && rawCategory !== 'ORDER')
      throw new BadRequestException('category must be SHIPPING or ORDER');
    const value = record(body);
    const amount = finite(value.value, 'value', 0.01);
    const minimumSubtotal = finite(value.minimumSubtotal, 'minimumSubtotal');
    const monthlyQuantity = finite(value.monthlyQuantity, 'monthlyQuantity', 1);
    const validityDays = finite(value.validityDays, 'validityDays', 1);
    const minimumBasis = value.minimumBasis;
    if (
      minimumBasis !== null &&
      minimumBasis !== 'GROSS_MERCHANDISE' &&
      minimumBasis !== 'DISCOUNTED_MERCHANDISE'
    ) {
      throw new BadRequestException(
        'minimumBasis must be GROSS_MERCHANDISE or DISCOUNTED_MERCHANDISE; null leaves it unconfigured',
      );
    }
    const active = value.active !== false;
    if (active && minimumBasis === null) {
      throw new BadRequestException(
        'Voucher entitlement cannot be activated without a minimumBasis',
      );
    }
    if (!Number.isInteger(monthlyQuantity) || !Number.isInteger(validityDays))
      throw new BadRequestException(
        'monthlyQuantity and validityDays must be integers',
      );
    if (value.active !== undefined && typeof value.active !== 'boolean')
      throw new BadRequestException('active must be boolean');
    await this.policies.saveVoucherEntitlement({
      tier: level,
      category: rawCategory,
      value: amount,
      minimum_subtotal: minimumSubtotal,
      minimum_basis: minimumBasis,
      monthly_quantity: monthlyQuantity,
      validity_days: validityDays,
      active,
    });
    return {
      tier: level,
      category: rawCategory,
      value: amount,
      minimumSubtotal,
      minimumBasis,
      monthlyQuantity,
      validityDays,
      active,
    };
  }

  @Get('free-shipping-rules')
  listFreeShippingRules() {
    return this.policies.listFreeShippingRules();
  }

  @Get('shipping-weight-surcharges')
  listShippingWeightSurcharges() {
    return this.policies.listShippingWeightSurchargeRules();
  }

  @Put('shipping-weight-surcharges/:zone')
  async saveShippingWeightSurcharge(
    @Param('zone') rawZone: string,
    @Body() body: unknown,
  ) {
    const value = record(body);
    const feePerKg = finite(value.feePerKg, 'feePerKg');
    if (value.roundingMode !== 'EXACT' && value.roundingMode !== 'CEIL') {
      throw new BadRequestException('roundingMode must be EXACT or CEIL');
    }
    if (value.active !== undefined && typeof value.active !== 'boolean')
      throw new BadRequestException('active must be boolean');
    const rule: ShippingWeightSurchargeRule = {
      zone: zone(rawZone),
      feePerKg,
      roundingMode: value.roundingMode,
      active: value.active === true,
    };
    await this.policies.saveShippingWeightSurchargeRule(rule);
    return rule;
  }

  @Put('free-shipping-rules/:zone/:tier')
  async saveFreeShippingRule(
    @Param('zone') rawZone: string,
    @Param('tier') rawTier: string,
    @Body() body: unknown,
  ) {
    const value = record(body);
    const selectedZone = zone(rawZone);
    const level = tier(Number(rawTier));
    const minimumSubtotal = finite(value.minimumSubtotal, 'minimumSubtotal');
    if (value.active !== undefined && typeof value.active !== 'boolean')
      throw new BadRequestException('active must be boolean');
    const rule = {
      zone: selectedZone,
      tier: level,
      minimumSubtotal,
      active: value.active !== false,
    };
    await this.policies.saveFreeShippingRule(rule);
    return rule;
  }

  @Put('tiers/:tier')
  async saveTierDiscount(
    @Param('tier') rawTier: string,
    @Body() body: unknown,
  ) {
    const level = tier(Number(rawTier));
    const value = record(body);
    const percentBasisPoints = finite(
      value.percentBasisPoints,
      'percentBasisPoints',
    );
    if (!Number.isInteger(percentBasisPoints) || percentBasisPoints > 10_000)
      throw new BadRequestException(
        'percentBasisPoints must be an integer from 0 to 10000',
      );
    if (typeof value.active !== 'boolean')
      throw new BadRequestException('active must be boolean');
    await this.policies.saveTierDiscount(
      level,
      percentBasisPoints,
      value.active,
    );
    return { tier: level, percentBasisPoints, active: value.active };
  }
}
