import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { TITLE_SEARCH_MAX_LENGTH, TitleSearchQuery } from './title-search.query';

class SearchableListQuery {
  @TitleSearchQuery()
  q?: string;
}

const parse = (q: unknown) => plainToInstance(SearchableListQuery, { q });

describe('TitleSearchQuery', () => {
  it('trims the typed text', async () => {
    const query = parse('  dune ');

    expect(query.q).toBe('dune');
    await expect(validate(query)).resolves.toEqual([]);
  });

  it('treats blank text as no search', async () => {
    const query = parse('   ');

    expect(query.q).toBeUndefined();
    await expect(validate(query)).resolves.toEqual([]);
  });

  it('rejects text longer than the limit', async () => {
    const errors = await validate(parse('a'.repeat(TITLE_SEARCH_MAX_LENGTH + 1)));

    expect(errors).toHaveLength(1);
  });
});
