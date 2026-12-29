import { Injectable } from '@nestjs/common';
import { CommandHandler, QueryHandler } from '@nestjs/cqrs';
import type { CartSnapshot } from '../domain/cart';
import { CartService } from './cart.service';
import {
  AddCartItemCommand,
  ClearCartCommand,
  GetCartQuery,
  MergeGuestCartCommand,
  RemoveCartItemCommand,
  SetCartItemQuantityCommand,
} from './cart.commands';

@Injectable()
@CommandHandler(AddCartItemCommand)
export class AddCartItemHandler {
  constructor(private readonly cart: CartService) {}

  execute(command: AddCartItemCommand): Promise<CartSnapshot> {
    return this.cart.add(command.owner, command.variantId, command.quantity);
  }
}

@Injectable()
@CommandHandler(SetCartItemQuantityCommand)
export class SetCartItemQuantityHandler {
  constructor(private readonly cart: CartService) {}

  execute(command: SetCartItemQuantityCommand): Promise<CartSnapshot> {
    return this.cart.setQuantity(
      command.owner,
      command.variantId,
      command.quantity,
    );
  }
}

@Injectable()
@CommandHandler(RemoveCartItemCommand)
export class RemoveCartItemHandler {
  constructor(private readonly cart: CartService) {}

  execute(command: RemoveCartItemCommand): Promise<CartSnapshot> {
    return this.cart.remove(command.owner, command.variantId);
  }
}

@Injectable()
@CommandHandler(ClearCartCommand)
export class ClearCartHandler {
  constructor(private readonly cart: CartService) {}

  execute(command: ClearCartCommand): Promise<void> {
    return this.cart.clear(command.owner);
  }
}

@Injectable()
@CommandHandler(MergeGuestCartCommand)
export class MergeGuestCartHandler {
  constructor(private readonly cart: CartService) {}

  execute(command: MergeGuestCartCommand): Promise<CartSnapshot> {
    return this.cart.mergeGuestIntoUser(command.userId, command.guestId);
  }
}

@Injectable()
@QueryHandler(GetCartQuery)
export class GetCartHandler {
  constructor(private readonly cart: CartService) {}

  execute(query: GetCartQuery): Promise<CartSnapshot> {
    return this.cart.get(query.owner);
  }
}
