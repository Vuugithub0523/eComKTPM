import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthenticationGuard } from '../../../shared/auth/authentication.guard';
import type { JwtClaims } from '../../../shared/auth/authentication-context';
import { RequirePermissions } from '../../../shared/auth/require-permissions.decorator';
import {
  PRICING_PORT,
  PricingRuleError,
  type PricingPort,
} from '../../pricing';
import { CART_PORT } from '../index';
import type { CartPort } from '../index';

type AuthenticatedRequest = Request & { user: JwtClaims };

function readItem(body: unknown): { variantId: string; qty: number } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new BadRequestException('Body must be an object');
  }
  const value = body as Record<string, unknown>;
  if (typeof value.variantId !== 'string' || !value.variantId.trim()) {
    throw new BadRequestException('variantId is required');
  }
  if (!Number.isSafeInteger(value.qty) || Number(value.qty) <= 0) {
    throw new BadRequestException('qty must be a positive integer');
  }
  return { variantId: value.variantId.trim(), qty: Number(value.qty) };
}

@Controller('cart')
@UseGuards(AuthenticationGuard)
@RequirePermissions('cart:write')
export class CartController {
  constructor(
    @Inject(CART_PORT) private readonly cart: CartPort,
    @Inject(PRICING_PORT) private readonly pricing: PricingPort,
  ) {}

  @Get()
  get(@Req() request: AuthenticatedRequest) {
    return this.cart.get(request.user.sub);
  }

  @Post('items')
  put(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    try {
      return this.cart.put(request.user.sub, readItem(body));
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Invalid cart item',
      );
    }
  }

  @Put('items/:variantId')
  update(
    @Req() request: AuthenticatedRequest,
    @Param('variantId') variantId: string,
    @Body() body: unknown,
  ) {
    if (typeof body !== 'object' || body === null || Array.isArray(body))
      throw new BadRequestException('Body must be an object');
    try {
      return this.cart.put(
        request.user.sub,
        readItem({ ...(body as Record<string, unknown>), variantId }),
      );
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Invalid cart item',
      );
    }
  }

  @Delete('items/:variantId')
  remove(
    @Req() request: AuthenticatedRequest,
    @Param('variantId') variantId: string,
  ) {
    return this.cart.remove(request.user.sub, variantId);
  }

  @Delete()
  async clear(@Req() request: AuthenticatedRequest) {
    await this.cart.clear(request.user.sub);
    return { cleared: true };
  }

  @Post('quote')
  async quote(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const cart = await this.cart.get(request.user.sub);
    if (cart.items.length === 0) throw new BadRequestException('Cart is empty');
    const value =
      typeof body === 'object' && body !== null && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};
    const codes = value.voucherCodes;
    if (codes !== undefined && value.voucherCode !== undefined) {
      throw new BadRequestException(
        'Use either voucherCodes or voucherCode, not both',
      );
    }
    if (
      codes !== undefined &&
      (!Array.isArray(codes) || codes.some((code) => typeof code !== 'string'))
    ) {
      throw new BadRequestException('voucherCodes must be an array of strings');
    }
    try {
      return await this.pricing.calculate({
        userId: request.user.sub,
        items: [...cart.items],
        ...(Array.isArray(codes) ? { voucherCodes: codes as string[] } : {}),
        ...(typeof value.voucherCode === 'string'
          ? { voucherCode: value.voucherCode }
          : {}),
      });
    } catch (error) {
      if (error instanceof PricingRuleError) {
        throw new BadRequestException({
          code: error.code,
          message: error.message,
        });
      }
      throw error;
    }
  }
}
