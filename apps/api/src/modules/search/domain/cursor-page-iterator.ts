export type CursorPage<T> = Readonly<{
  items: readonly T[];
  nextCursor: string | null;
}>;

export class CursorPageIterator<T> implements AsyncIterableIterator<T> {
  private cursor: string | undefined;
  private items: readonly T[] = [];
  private offset = 0;
  private complete = false;

  constructor(
    private readonly fetchPage: (
      cursor: string | undefined,
    ) => Promise<CursorPage<T>>,
    initialCursor?: string,
  ) {
    this.cursor = initialCursor;
  }

  async next(): Promise<IteratorResult<T>> {
    while (this.offset >= this.items.length && !this.complete) {
      const previousCursor = this.cursor;
      const page = await this.fetchPage(this.cursor);
      if (page.items.length === 0 && page.nextCursor !== null) {
        throw new Error('Cursor page is empty but reports another page');
      }
      if (page.nextCursor !== null && page.nextCursor === previousCursor) {
        throw new Error('Cursor page did not advance');
      }

      this.items = page.items;
      this.offset = 0;
      this.cursor = page.nextCursor ?? undefined;
      this.complete = page.nextCursor === null;
    }

    if (this.offset >= this.items.length) {
      return { done: true, value: undefined };
    }
    return { done: false, value: this.items[this.offset++]! };
  }

  [Symbol.asyncIterator](): AsyncIterableIterator<T> {
    return this;
  }
}
