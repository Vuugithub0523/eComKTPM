import { CursorPageIterator } from './cursor-page-iterator';

describe('CursorPageIterator', () => {
  it('iterates items across pages until no cursor remains', async () => {
    const cursors: (string | undefined)[] = [];
    let pageNumber = 0;
    const fetchPage = async (cursor: string | undefined) => {
      cursors.push(cursor);
      pageNumber += 1;
      return pageNumber === 1
        ? { items: ['a', 'b'], nextCursor: 'page-2' }
        : { items: ['c'], nextCursor: null };
    };
    const iterator = new CursorPageIterator<string>(fetchPage);
    const items: string[] = [];

    for await (const item of iterator) {
      items.push(item);
    }

    expect(items).toEqual(['a', 'b', 'c']);
    expect(cursors).toEqual([undefined, 'page-2']);
  });

  it('rejects a page that cannot advance', async () => {
    const iterator = new CursorPageIterator(
      async () => ({ items: ['a'], nextCursor: 'same' }),
      'same',
    );

    await expect(iterator.next()).rejects.toThrow(
      'Cursor page did not advance',
    );
  });
});
