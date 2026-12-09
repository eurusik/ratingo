import * as fc from 'fast-check';

import { chunksOf } from './array.utils';

describe('chunksOf', () => {
  it('splits items into ordered chunks of at most the given size', () => {
    fc.assert(
      fc.property(fc.array(fc.integer()), fc.integer({ min: 1, max: 10 }), (items, size) => {
        const chunks = chunksOf(items, size);
        expect(chunks.flat()).toEqual(items);
        expect(chunks.every((chunk) => chunk.length > 0 && chunk.length <= size)).toBe(true);
        expect(chunks.slice(0, -1).every((chunk) => chunk.length === size)).toBe(true);
      }),
    );
  });

  it('returns no chunks for no items', () => {
    expect(chunksOf([], 3)).toEqual([]);
  });
});
