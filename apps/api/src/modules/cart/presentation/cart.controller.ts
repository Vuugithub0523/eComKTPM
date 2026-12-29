import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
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
  AddCartItemCommand,
  ClearCartCommand,
  GetCartQuery,
  MergeGuestCartCommand,
  RemoveCartItemCommand,
  SetCartItemQuantityCommand,
} from '../application/cart.commands';
import { CartVariantNotFoundError } from '../application/cart.errors';
import type { CartOwner } from '../domain/cart';

type AuthenticatedRequest = Request & { user?: JwtClaims };

@Controller('cart')
export class CartController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('cart:write')
  getUserCart(@Req() request: AuthenticatedRequest) {
    return this.queries.execute(new GetCartQuery(userOwner(request)));
  }

  @Post('items')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('cart:write')
  addUserItem(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.dispatch(this.addItem(userOwner(request), body));
  }

  @Put('items/:variantId')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('cart:write')
  setUserItem(
    @Req() request: AuthenticatedRequest,
    @Param('variantId', new ParseUUIDPipe({ version: '4' })) variantId: string,
    @Body() body: unknown,
  ) {
    return this.dispatch(
      this.setItemQuantity(userOwner(request), variantId, body),
    );
  }

  @Delete('items/:variantId')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('cart:write')
  removeUserItem(
    @Req() request: AuthenticatedRequest,
    @Param('variantId', new ParseUUIDPipe({ version: '4' })) variantId: string,
  ) {
    return this.commands.execute(
      new RemoveCartItemCommand(userOwner(request), variantId),
    );
  }

  @Delete()
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('cart:write')
  clearUserCart(@Req() request: AuthenticatedRequest) {
    return this.commands.execute(new ClearCartCommand(userOwner(request)));
  }

  @Get('guest/:guestId')
  getGuestCart(
    @Param('guestId', new ParseUUIDPipe({ version: '4' })) guestId: string,
  ) {
    return this.queries.execute(
      new GetCartQuery({ type: 'guest', id: guestId }),
    );
  }

  @Post('guest/:guestId/items')
  addGuestItem(
    @Param('guestId', new ParseUUIDPipe({ version: '4' })) guestId: string,
    @Body() body: unknown,
  ) {
    return this.dispatch(this.addItem({ type: 'guest', id: guestId }, body));
  }

  @Put('guest/:guestId/items/:variantId')
  setGuestItem(
    @Param('guestId', new ParseUUIDPipe({ version: '4' })) guestId: string,
    @Param('variantId', new ParseUUIDPipe({ version: '4' })) variantId: string,
    @Body() body: unknown,
  ) {
    return this.dispatch(
      this.setItemQuantity({ type: 'guest', id: guestId }, variantId, body),
    );
  }

  @Delete('guest/:guestId/items/:variantId')
  removeGuestItem(
    @Param('guestId', new ParseUUIDPipe({ version: '4' })) guestId: string,
    @Param('variantId', new ParseUUIDPipe({ version: '4' })) variantId: string,
  ) {
    return this.commands.execute(
      new RemoveCartItemCommand({ type: 'guest', id: guestId }, variantId),
    );
  }

  @Delete('guest/:guestId')
  clearGuestCart(
    @Param('guestId', new ParseUUIDPipe({ version: '4' })) guestId: string,
  ) {
    return this.commands.execute(
      new ClearCartCommand({ type: 'guest', id: guestId }),
    );
  }

  @Post('merge')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('cart:write')
  mergeGuestCart(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const input = readObject(body);
    const guestId = readUuid(input.guestId, 'guestId');
    return this.commands.execute(
      new MergeGuestCartCommand(userOwner(request).id, guestId),
    );
  }

  private addItem(owner: CartOwner, body: unknown) {
    const input = readObject(body);
    const variantId = readUuid(input.variantId, 'variantId');
    return this.commands.execute(
      new AddCartItemCommand(owner, variantId, readQuantity(input.quantity)),
    );
  }

  private setItemQuantity(owner: CartOwner, variantId: string, body: unknown) {
    const input = readObject(body);
    return this.commands.execute(
      new SetCartItemQuantityCommand(
        owner,
        variantId,
        readQuantity(input.quantity),
      ),
    );
  }

  private async dispatch<T>(action: Promise<T>): Promise<T> {
    try {
      return await action;
    } catch (error) {
      return translateCartError(error);
    }
  }
}

function userOwner(request: AuthenticatedRequest): CartOwner {
  const userId = request.user?.sub;
  if (!userId) {
    throw new UnauthorizedException('Authenticated user is required');
  }
  return { type: 'user', id: userId };
}

function readObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('Request body must be an object');
  }
  return value as Record<string, unknown>;
}

function readQuantity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new BadRequestException('quantity must be a positive safe integer');
  }
  return value;
}

function readUuid(value: unknown, field: string): string {
  if (
    typeof value !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new BadRequestException(`${field} must be a UUID v4`);
  }
  return value;
}

export function translateCartError(error: unknown): never {
  if (error instanceof CartVariantNotFoundError) {
    throw new NotFoundException(error.message);
  }
  throw error;
}
