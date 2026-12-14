import { getDictionary } from '@/shared/i18n';
import { alsoKnownAsNote, byRelevance } from './library-search';
import type { LibraryTitle } from './library-title';

const title = (mediaItemId: string, searchRelevance?: number): LibraryTitle => ({
  mediaItemId,
  type: 'movie',
  slug: mediaItemId,
  title: mediaItemId,
  searchRelevance,
});

describe('byRelevance', () => {
  it('puts the best match first and keeps the list order for equal or missing relevance', () => {
    const items = [title('a', 1), title('b'), title('c', 5), title('d', 1), title('e')];

    expect(byRelevance(items, (item) => item).map((item) => item.mediaItemId)).toEqual([
      'c',
      'a',
      'd',
      'b',
      'e',
    ]);
  });
});

describe('alsoKnownAsNote', () => {
  it('names the alternative title the search matched', () => {
    const uk = getDictionary('uk');

    expect(alsoKnownAsNote({ ...title('m'), alsoKnownAs: 'Brighton Falls' }, uk)).toBe(
      'також: Brighton Falls',
    );
    expect(alsoKnownAsNote(title('m'), uk)).toBeUndefined();
  });
});
