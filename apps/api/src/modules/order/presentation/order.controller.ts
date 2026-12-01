import {
  Body,
  BadGatewayException,
  ConflictException,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  Post,
  BadRequestException,
  ForbiddenException,
  Req,
  UseGuards,
  Headers,
} from '@nestjs/common';
import type { Request } from 'express';
import { InsufficientStockError } from '../../inventory';
import { AuthenticationGuard } from '../../../shared/auth/authentication.guard';
import type { JwtClaims } from '../../../shared/auth/authentication-context';
import {
  InvalidPlaceOrderError,
  InvalidPricingQuoteError,
} from '../application/order.errors';
import { PlaceOrderHandler } from '../application/commands/place-order.handler';
import { CancelOrderHandler } from '../application/commands/cancel-order.handler';
import { InvalidOrderTransitionError } from '../domain/order-state';
import {
  OrderNotFoundError,
  OrderOwnershipError,
} from '../domain/order.errors';
import type { PlaceOrderDto } from './place-order.dto';
import { CANCEL_ORDER_HANDLER, PLACE_ORDER_HANDLER } from '../order.tokens';

type AuthenticatedRequest = Request & { user: JwtClaims };

@Controller('orders')
@UseGuards(AuthenticationGuard)
export class OrderController {
  constructor(
    @Inject(PLACE_ORDER_HANDLER)
    private readonly placeOrder: PlaceOrderHandler<unknown>,
    @Inject(CANCEL_ORDER_HANDLER)
    private readonly cancelOrder: CancelOrderHandler<unknown>,
  ) {}

  @Post()
  async place(
    @Body() body: PlaceOrderDto,
    @Req() request: AuthenticatedRequest,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    try {
      return await this.placeOrder.execute({
        ...body,
        customerId: request.user.sub,
        ...(correlationId ? { correlationId } : {}),
      });
    } catch (error) {
      if (error instanceof InsufficientStockError) {
        throw new ConflictException(error.message);
      }
      if (error instanceof InvalidPlaceOrderError) {
        throw new BadRequestException(error.message);
      }
      if (error instanceof InvalidPricingQuoteError) {
        throw new BadGatewayException(error.message);
      }
      throw error;
    }
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async cancel(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
    @Headers('x-correlation-id') correlationId?: string,
  ): Promise<void> {
    try {
      await this.cancelOrder.execute({
        orderId: id,
        customerId: request.user.sub,
        ...(correlationId ? { correlationId } : {}),
      });
    } catch (error) {
      if (error instanceof OrderNotFoundError) {
        throw new NotFoundException(error.message);
      }
      if (error instanceof OrderOwnershipError) {
        throw new ForbiddenException(error.message);
      }
      if (error instanceof InvalidOrderTransitionError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }
}
