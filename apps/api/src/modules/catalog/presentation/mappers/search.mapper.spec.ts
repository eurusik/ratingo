import { MediaType } from '@/common/enums/media-type.enum';
import {
  type LocalSearchResultItem,
  SEARCH_SOURCE,
  type TmdbSearchResultItem,
} from '@/modules/catalog/domain/types/search.types';
import { TitleNameKind } from '@/modules/shared/title-search';
import { titleMatchFixture } from '@/modules/shared/title-search/testing';

import { SearchMapper } from './search.mapper';

const localItem = (overrides: Partial<LocalSearchResultItem> = {}): LocalSearchResultItem => ({
  source: SEARCH_SOURCE.LOCAL,
  type: MediaType.MOVIE,
  id: 'uuid-1',
  slug: 'the-matrix',
  tmdbId: 603,
  title: 'Матриця',
  originalTitle: 'The Matrix',
  englishTitle: null,
  year: 1999,
  posterPath: '/poster.jpg',
  rating: 8.7,
  alternativeTitles: null,
  match: titleMatchFixture(),
  ...overrides,
});

const tmdbItem = (overrides: Partial<TmdbSearchResultItem> = {}): TmdbSearchResultItem => ({
  source: SEARCH_SOURCE.TMDB,
  type: MediaType.MOVIE,
  tmdbId: 335983,
  title: 'Веном',
  originalTitle: 'Venom',
  year: 2018,
  posterPath: null,
  rating: 6.8,
  isImported: false,
  alternativeTitles: null,
  match: titleMatchFixture(),
  ...overrides,
});

const viaAlternative = (name: string) =>
  titleMatchFixture({ nameKind: TitleNameKind.ALTERNATIVE, matchedName: name });

describe('SearchMapper', () => {
  it('keeps the ranked order in results and splits the same order into local and tmdb', () => {
    const venom = tmdbItem();
    const lastDance = localItem({ id: 'uuid-2', tmdbId: 912649, title: 'Веном: Останній танець' });

    const dto = SearchMapper.toResponseDto({
      query: 'веном',
      searchedAs: null,
      results: [venom, lastDance],
    });

    expect(dto.results.map((item) => item.tmdbId)).toEqual([335983, 912649]);
    expect(dto.local.map((item) => item.tmdbId)).toEqual([912649]);
    expect(dto.tmdb.map((item) => item.tmdbId)).toEqual([335983]);
  });

  it('maps a catalog title with poster URLs and marks it imported', () => {
    const [dto] = SearchMapper.toResponseDto({
      query: 'matrix',
      searchedAs: null,
      results: [localItem()],
    }).results;

    expect(dto).toMatchObject({
      source: 'local',
      id: 'uuid-1',
      mediaItemId: 'uuid-1',
      slug: 'the-matrix',
      isImported: true,
      poster: { thumb: 'https://image.tmdb.org/t/p/w154/poster.jpg' },
      matchedAlternativeTitle: null,
    });
  });

  it('keeps the import flag and a null poster of a TMDB title', () => {
    const [dto] = SearchMapper.toResponseDto({
      query: 'venom',
      searchedAs: null,
      results: [tmdbItem({ isImported: true })],
    }).results;

    expect(dto).toMatchObject({ source: 'tmdb', isImported: true, poster: null });
  });

  it('shows the alternative name the title was found by', () => {
    const [dto] = SearchMapper.toResponseDto({
      query: 'brighton falls',
      searchedAs: null,
      results: [localItem({ title: 'Бамблбі', match: viaAlternative('Brighton Falls') })],
    }).results;

    expect(dto.matchedAlternativeTitle).toBe('Brighton Falls');
  });

  it('skips an alternative name that only repeats the shown title', () => {
    const [dto] = SearchMapper.toResponseDto({
      query: 'the matrix',
      searchedAs: null,
      results: [localItem({ match: viaAlternative('the matrix') })],
    }).results;

    expect(dto.matchedAlternativeTitle).toBeNull();
  });

  it('offers a Latin alternative name for a TMDB title matched by its own name', () => {
    const [dto] = SearchMapper.toResponseDto({
      query: 'веном',
      searchedAs: null,
      results: [tmdbItem({ alternativeTitles: ['Веном', 'Веном 1', 'Venom 1'] })],
    }).results;

    expect(dto.matchedAlternativeTitle).toBe('Venom 1');
  });

  it('falls back to the first other alternative name when none is Latin', () => {
    const [dto] = SearchMapper.toResponseDto({
      query: 'веном',
      searchedAs: null,
      results: [tmdbItem({ alternativeTitles: ['Веном', 'Веном 1'] })],
    }).results;

    expect(dto.matchedAlternativeTitle).toBe('Веном 1');
  });
});
