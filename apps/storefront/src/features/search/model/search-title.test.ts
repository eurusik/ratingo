import type { SearchItem } from '@/shared/api';
import { fromSearchItem } from './search-title';

const item = (overrides: Partial<SearchItem>): SearchItem =>
  ({
    source: 'local',
    type: 'show',
    tmdbId: 95479,
    title: 'Магічна битва',
    originalTitle: '呪術廻戦',
    ...overrides,
  }) as SearchItem;

describe('fromSearchItem English title', () => {
  it('keeps a local title’s English title, or null when it has none', () => {
    expect(fromSearchItem(item({ englishTitle: 'JUJUTSU KAISEN' })).englishTitle).toBe(
      'JUJUTSU KAISEN',
    );
    expect(fromSearchItem(item({ englishTitle: null })).englishTitle).toBeNull();
  });

  it('leaves it unknown for a title found only on TMDB', () => {
    expect(fromSearchItem(item({ source: 'tmdb' })).englishTitle).toBeUndefined();
  });
});
