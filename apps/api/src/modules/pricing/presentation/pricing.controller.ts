import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import type { Request } from 'express';
import type { JwtClaims } from '../../../shared/auth/authentication-context';
import { AuthenticationGuard } from '../../../shared/auth/authentication.guard';
import { RequirePermissions } from '../../../shared/auth/require-permissions.decorator';
import {
  CalculatePriceQuery,
  CreateVoucherCommand,
  ListVouchersQuery,
  UpdateVoucherCommand,
} from '../application/pricing.commands';
import {
  InvalidPricingInputError,
  InvalidVoucherError,
  PricingVariantNotFoundError,
  VoucherNotApplicableError,
  VoucherNotFoundError,
  VoucherReservedError,
} from '../application/pricing.errors';
import type {
  VoucherRule,
  VoucherType,
  VoucherValueType,
} from '../application/pricing.policy';

type AuthenticatedRequest = Request & { user?: JwtClaims };

@Controller('pricing')
export class PricingController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Post('quote')
  @UseGuards(AuthenticationGuard)
  async quote(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const userId = request.user?.sub;
    if (!userId) {
      throw new UnauthorizedException('Authenticated user is required');
    }
    const input = readObject(body);
    if (input.voucherCode !== undefined && input.voucherCodes !== undefined) {
      throw new BadRequestException(
        'Use voucherCode or voucherCodes, not both',
      );
    }
    try {
      return await this.queries.execute(
        new CalculatePriceQuery({
          userId,
          items: readItems(input.items),
          ...(input.voucherCode !== undefined
            ? { voucherCodes: [readString(input, 'voucherCode')] }
            : {}),
          ...(input.voucherCodes !== undefined
            ? { voucherCodes: readStringArray(input.voucherCodes) }
            : {}),
          ...(input.distanceKm !== undefined
            ? {
                distanceKm: readNonNegativeNumber(
                  input.distanceKm,
                  'distanceKm',
                ),
              }
            : {}),
        }),
      );
    } catch (error) {
      this.translate(error);
    }
  }

  @Get('admin/vouchers')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('pricing:write')
  listVouchers() {
    return this.queries.execute(new ListVouchersQuery());
  }

  @Post('admin/vouchers')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('pricing:write')
  async createVoucher(@Body() body: unknown) {
    try {
      return await this.commands.execute(
        new CreateVoucherCommand(parseVoucher(body)),
      );
    } catch (error) {
      this.translate(error);
    }
  }

  @Patch('admin/vouchers/:code')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('pricing:write')
  async updateVoucher(@Param('code') code: string, @Body() body: unknown) {
    const input = readObject(body);
    const changes: {
      -readonly [Key in Exclude<keyof VoucherRule, 'code'>]?: VoucherRule[Key];
    } = {};
    if ('type' in input) {
      changes.type = readVoucherType(input.type);
    }
    if ('valueType' in input) {
      changes.valueType = readValueType(input.valueType);
    }
    if ('value' in input) {
      changes.value = readPositiveNumber(input.value, 'value');
    }
    if ('minSubtotal' in input) {
      changes.minSubtotal = readNonNegativeNumber(
        input.minSubtotal,
        'minSubtotal',
      );
    }
    if ('maxDiscount' in input) {
      changes.maxDiscount =
        input.maxDiscount === null
          ? null
          : readPositiveNumber(input.maxDiscount, 'maxDiscount');
    }
    if ('active' in input) {
      if (typeof input.active !== 'boolean') {
        throw new BadRequestException('active must be boolean');
      }
      changes.active = input.active;
    }
    if ('validFrom' in input) {
      changes.validFrom = readNullableDate(input.validFrom, 'validFrom');
    }
    if ('validUntil' in input) {
      changes.validUntil = readNullableDate(input.validUntil, 'validUntil');
    }
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('At least one voucher field is required');
    }
    try {
      await this.commands.execute(new UpdateVoucherCommand(code, changes));
    } catch (error) {
      this.translate(error);
    }
  }

  private translate(error: unknown): never {
    if (
      error instanceof InvalidPricingInputError ||
      error instanceof InvalidVoucherError ||
      error instanceof VoucherNotApplicableError ||
      error instanceof BadRequestException
    ) {
      throw new BadRequestException(error.message);
    }
    if (
      error instanceof PricingVariantNotFoundError ||
      error instanceof VoucherNotFoundError
    ) {
      throw new NotFoundException(error.message);
    }
    if (error instanceof VoucherReservedError || isUniqueViolation(error)) {
      throw new ConflictException(
        error instanceof Error ? error.message : 'Pricing resource conflicts',
      );
    }
    throw error;
  }
}

function readObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('Request body must be an object');
  }
  return value as Record<string, unknown>;
}

function readString(input: Record<string, unknown>, field: string): string {
  const value = input[field];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new BadRequestException(`${field} is required`);
  }
  return value;
}

function readStringArray(value: unknown): string[] {
  if (
    !Array.isArray(value) ||
    !value.every((item) => typeof item === 'string' && item.trim().length > 0)
  ) {
    throw new BadRequestException('voucherCodes must be an array of strings');
  }
  return value;
}

function readItems(value: unknown): { variantId: string; qty: number }[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new BadRequestException('items must be a non-empty array');
  }
  return value.map((item) => {
    const input = readObject(item);
    const qty = input.qty;
    if (typeof qty !== 'number' || !Number.isSafeInteger(qty) || qty <= 0) {
      throw new BadRequestException('item qty must be a positive integer');
    }
    return { variantId: readString(input, 'variantId'), qty };
  });
}

function readVoucherType(value: unknown): VoucherType {
  if (value !== 'SHIPPING' && value !== 'ORDER_DISCOUNT') {
    throw new BadRequestException('type must be SHIPPING or ORDER_DISCOUNT');
  }
  return value;
}

function readValueType(value: unknown): VoucherValueType {
  if (value !== 'PERCENT' && value !== 'FIXED') {
    throw new BadRequestException('valueType must be PERCENT or FIXED');
  }
  return value;
}

function readPositiveNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new BadRequestException(`${field} must be a positive number`);
  }
  return value;
}

function readNonNegativeNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new BadRequestException(`${field} must be a non-negative number`);
  }
  return value;
}

function readNullableDate(value: unknown, field: string): string | null {
  if (value === null) {
    return null;
  }
  if (
    typeof value !== 'string' ||
    !Number.isFinite(new Date(value).getTime())
  ) {
    throw new BadRequestException(`${field} must be an ISO date or null`);
  }
  return new Date(value).toISOString();
}

function parseVoucher(body: unknown): VoucherRule {
  const input = readObject(body);
  return {
    code: readString(input, 'code').toUpperCase(),
    type: readVoucherType(input.type),
    valueType: readValueType(input.valueType),
    value: readPositiveNumber(input.value, 'value'),
    minSubtotal: readNonNegativeNumber(input.minSubtotal ?? 0, 'minSubtotal'),
    maxDiscount:
      input.maxDiscount === undefined || input.maxDiscount === null
        ? null
        : readPositiveNumber(input.maxDiscount, 'maxDiscount'),
    active: input.active === undefined ? true : readBoolean(input.active),
    validFrom: readNullableDate(input.validFrom ?? null, 'validFrom'),
    validUntil: readNullableDate(input.validUntil ?? null, 'validUntil'),
  };
}

function readBoolean(value: unknown): boolean {
  if (typeof value !== 'boolean') {
    throw new BadRequestException('active must be boolean');
  }
  return value;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === '23505'
  );
}
