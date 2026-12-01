export class StockItem {
  constructor(
    readonly variantId: string,
    readonly onHand: number,
    readonly reserved: number,
  ) {
    if (
      !variantId ||
      !Number.isInteger(onHand) ||
      !Number.isInteger(reserved) ||
      onHand < 0 ||
      reserved < 0 ||
      reserved > onHand
    ) {
      throw new Error('Invalid stock item');
    }
  }

  get available(): number {
    return this.onHand - this.reserved;
  }

  reserve(quantity: number): StockItem {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error('Reservation quantity must be a positive integer');
    }
    if (quantity > this.available) {
      throw new Error(
        `Insufficient stock for variant ${this.variantId}: requested ${quantity}, available ${this.available}`,
      );
    }
    return new StockItem(this.variantId, this.onHand, this.reserved + quantity);
  }

  release(quantity: number): StockItem {
    if (
      !Number.isInteger(quantity) ||
      quantity <= 0 ||
      quantity > this.reserved
    ) {
      throw new Error('Invalid stock release quantity');
    }
    return new StockItem(this.variantId, this.onHand, this.reserved - quantity);
  }
}
