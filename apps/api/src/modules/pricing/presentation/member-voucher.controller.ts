import { Controller, Get, Inject, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthenticationGuard } from '../../../shared/auth/authentication.guard';
import type { JwtClaims } from '../../../shared/auth/authentication-context';
import { RequirePermissions } from '../../../shared/auth/require-permissions.decorator';
import { PRICING_PORT } from '../index';
import type { PricingPort } from '../index';

type AuthenticatedRequest = Request & { user: JwtClaims };

@Controller('pricing/vouchers')
@UseGuards(AuthenticationGuard)
@RequirePermissions('cart:write')
export class MemberVoucherController {
  constructor(@Inject(PRICING_PORT) private readonly pricing: PricingPort) {}

  @Get('me')
  listMine(@Req() request: AuthenticatedRequest) {
    return this.pricing.availableVouchers(request.user.sub);
  }
}
