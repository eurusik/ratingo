import { Test, TestingModule } from '@nestjs/testing';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { MediaType } from '@/common/enums/media-type.enum';
import { DatabaseException } from '@/common/exceptions/database.exception';

import { SEARCH_CONFIG } from '@/modules/catalog/domain/constants/catalog.constants';
import { type LocalSearchResult } from '@/modules/catalog/domain/models/search-result.model';
import {
  type IMediaMetadataPort,
  MEDIA_METADATA_PORT,
  type MetadataSearchResult,
} from '@/modules/catalog/domain/ports/media-metadata.port';
import {
  type ITitleMatchPort,
  TITLE_MATCH_PORT,
} from '@/modules/catalog/domain/ports/title-match.port';
import { MEDIA_REPOSITORY } from '@/modules/catalog/domain/repositories/media.repository.interface';
import { SEARCH_SOURCE } from '@/modules/catalog/domain/types/search.types';
import { type TitleMatch, TitleMatchTier } from '@/modules/shared/title-search';
import { titleMatchFixture } from '@/modules/shared/title-search/testing';

import { CatalogSearchService } from './catalog-search.service';

const localTitle = (overrides: Partial<LocalSearchResult> = {}): LocalSearchResult => ({
  id: 'uuid-1',
  tmdbId: 100,
  type: MediaType.MOVIE,
  title: 'Local Movie',
  originalTitle: 'Original Local',
  englishTitle: null,
  alternativeTitles: null,
  slug: 'local-movie',
  posterPath: '/local.jpg',
  rating: 8.5,
  releaseDate: new Date('2023-01-01T00:00:00Z'),
  ingestionStatus: 'ready',
  voteCount: 1000,
  popularity: 10,
  match: titleMatchFixture(),
  ...overrides,
});

const providerTitle = (
  tmdbId: number,
  overrides: Partial<MetadataSearchResult> = {},
): MetadataSearchResult => ({
  externalIds: { tmdbId },
  type: MediaType.MOVIE,
  title: `TMDB ${tmdbId}`,
  originalTitle: null,
  posterPath: null,
  rating: 7,
  releaseDate: '2024-01-01',
  voteCount: 1000,
  popularity: 10,
  ...overrides,
});

describe('CatalogSearchService', () => {
  let service: CatalogSearchService;
  let mediaRepository: { search: jest.Mock; findManyByTmdbIds: jest.Mock };
  let metadataPort: jest.Mocked<IMediaMetadataPort>;
  let titleMatchPort: jest.Mocked<ITitleMatchPort>;

  const classifyAs = (matches: Record<string, TitleMatch>) =>
    titleMatchPort.classify.mockResolvedValue(new Map(Object.entries(matches)));

  const shownKeys = async (query: string) =>
    (await service.search(query)).results.map((item) => `${item.source}:${item.tmdbId}`);

  beforeEach(async () => {
    mediaRepository = {
      search: jest.fn().mockResolvedValue([]),
      findManyByTmdbIds: jest.fn().mockResolvedValue([]),
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CatalogSearchService,
        { provide: MEDIA_REPOSITORY, useValue: mediaRepository },
        {
          provide: MEDIA_METADATA_PORT,
          useValue: { getMovie: jest.fn(), getShow: jest.fn(), searchMulti: jest.fn() },
        },
        { provide: TITLE_MATCH_PORT, useValue: { classify: jest.fn() } },
      ],
    }).compile();

    service = module.get(CatalogSearchService);
    metadataPort = module.get(MEDIA_METADATA_PORT);
    titleMatchPort = module.get(TITLE_MATCH_PORT);
    metadataPort.searchMulti.mockResolvedValue([]);
    titleMatchPort.classify.mockImplementation(
      async (_query, candidates) =>
        new Map(candidates.map((candidate) => [candidate.key, titleMatchFixture()])),
    );
  });

  it('returns nothing for a query shorter than the minimum', async () => {
    await expect(service.search('a')).resolves.toEqual({
      query: 'a',
      searchedAs: null,
      results: [],
    });
    expect(mediaRepository.search).not.toHaveBeenCalled();
    expect(metadataPort.searchMulti).not.toHaveBeenCalled();
  });

  it('skips a query made only of punctuation', async () => {
    await expect(service.search('?!.')).resolves.toEqual({
      query: '?!.',
      searchedAs: null,
      results: [],
    });
    expect(mediaRepository.search).not.toHaveBeenCalled();
  });

  it('searches the catalog with the parsed query and TMDB without the typed year', async () => {
    await service.search('  дюна   1984 ');

    expect(mediaRepository.search).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'дюна 1984', yearlessText: 'дюна', year: 1984 }),
      SEARCH_CONFIG.RESULTS_LIMIT,
    );
    expect(metadataPort.searchMulti).toHaveBeenCalledWith('дюна', 1);
  });

  it('ranks a TMDB title that matches exactly above a catalog title that only starts with the query', async () => {
    mediaRepository.search.mockResolvedValue([
      localTitle({
        tmdbId: 912649,
        voteCount: 4390,
        match: titleMatchFixture({ tier: TitleMatchTier.PREFIX, hasExtraWords: true }),
      }),
    ]);
    metadataPort.searchMulti.mockResolvedValue([providerTitle(335983, { voteCount: 17068 })]);
    classifyAs({ 'movie:335983': titleMatchFixture() });

    await expect(shownKeys('веном')).resolves.toEqual(['tmdb:335983', 'local:912649']);
  });

  it('searches again in the Ukrainian layout when a Latin query finds nothing strong', async () => {
    mediaRepository.search.mockImplementation(async (query: { text: string }) =>
      query.text === 'крик' ? [localTitle({ tmdbId: 4232, title: 'Крик' })] : [],
    );

    const result = await service.search('Rhbr');

    expect(result.searchedAs).toBe('крик');
    expect(result.results.map((item) => item.tmdbId)).toEqual([4232]);
    expect(metadataPort.searchMulti).toHaveBeenLastCalledWith('крик', 1);
  });

  it('keeps the typed query when the retyped one finds nothing strong either', async () => {
    metadataPort.searchMulti.mockResolvedValue([providerTitle(200)]);

    const result = await service.search('qwerty');

    expect(result.searchedAs).toBeNull();
    expect(result.results.map((item) => item.tmdbId)).toEqual([200]);
  });

  it('keeps the typed results when the retyped search fails', async () => {
    metadataPort.searchMulti.mockResolvedValue([providerTitle(200)]);
    mediaRepository.search
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('connection reset'));

    const result = await service.search('qwerty');

    expect(result.searchedAs).toBeNull();
    expect(result.results.map((item) => item.tmdbId)).toEqual([200]);
  });

  it('does not retype a Latin query that already matches strongly', async () => {
    mediaRepository.search.mockResolvedValue([localTitle()]);

    const result = await service.search('dune');

    expect(result.searchedAs).toBeNull();
    expect(mediaRepository.search).toHaveBeenCalledTimes(1);
  });

  it('keeps one entry per title and prefers the catalog one', async () => {
    mediaRepository.search.mockResolvedValue([localTitle({ tmdbId: 100 })]);
    metadataPort.searchMulti.mockResolvedValue([providerTitle(100), providerTitle(200)]);

    await expect(shownKeys('local')).resolves.toEqual(['local:100', 'tmdb:200']);
    expect(titleMatchPort.classify).toHaveBeenCalledWith(expect.anything(), [
      expect.objectContaining({ key: 'movie:200' }),
    ]);
  });

  it('does not treat a show and a movie with the same TMDB id as one title', async () => {
    mediaRepository.search.mockResolvedValue([localTitle({ tmdbId: 100, type: MediaType.MOVIE })]);
    metadataPort.searchMulti.mockResolvedValue([providerTitle(100, { type: MediaType.SHOW })]);

    const keys = (await service.search('local')).results.map(
      (item) => `${item.type}:${item.tmdbId}`,
    );

    expect(keys).toEqual(expect.arrayContaining(['movie:100', 'show:100']));
  });

  it('keeps a TMDB title found by a name we do not store, next to strong catalog matches', async () => {
    mediaRepository.search.mockResolvedValue([localTitle({ tmdbId: 48311, voteCount: 300 })]);
    metadataPort.searchMulti.mockResolvedValue([providerTitle(496243, { voteCount: 19946 })]);
    classifyAs({});

    const { results } = await service.search('parasite');

    expect(results.map((item) => item.tmdbId)).toEqual([496243, 48311]);
    expect(results[0].match.tier).toBe(TitleMatchTier.PROVIDER);
  });

  it('lifts a fuzzy catalog title to a provider match when TMDB found it too', async () => {
    mediaRepository.search.mockResolvedValue([
      localTitle({ tmdbId: 157336, match: titleMatchFixture({ tier: TitleMatchTier.FUZZY }) }),
    ]);
    metadataPort.searchMulti.mockResolvedValue([providerTitle(157336)]);

    const { results } = await service.search('interstelar');

    expect(results[0].match.tier).toBe(TitleMatchTier.PROVIDER);
  });

  it('treats a TMDB title that only resembles the query as found by TMDB', async () => {
    metadataPort.searchMulti.mockResolvedValue([
      providerTitle(603, { voteCount: 27240 }),
      providerTitle(604, { voteCount: 12670 }),
    ]);
    classifyAs({ 'movie:603': titleMatchFixture({ tier: TitleMatchTier.FUZZY, similarity: 0.6 }) });

    const { results } = await service.search('матрица');

    expect(results.map((item) => item.tmdbId)).toEqual([603, 604]);
    expect(results[0].match.tier).toBe(TitleMatchTier.PROVIDER);
  });

  it('drops fuzzy neighbours once a strong match exists', async () => {
    mediaRepository.search.mockResolvedValue([
      localTitle({ tmdbId: 475557, voteCount: 27417 }),
      localTitle({
        tmdbId: 1,
        voteCount: 1010,
        match: titleMatchFixture({ tier: TitleMatchTier.FUZZY, similarity: 0.38 }),
      }),
    ]);

    await expect(shownKeys('джокер')).resolves.toEqual(['local:475557']);
  });

  it('marks TMDB titles that are already imported and adds their stored alternative names', async () => {
    metadataPort.searchMulti.mockResolvedValue([providerTitle(200), providerTitle(300)]);
    mediaRepository.findManyByTmdbIds.mockResolvedValue([
      {
        id: 'm',
        tmdbId: 200,
        type: MediaType.MOVIE,
        alternativeTitles: ['Venom 1'],
        ingestionStatus: IngestionStatus.READY,
      },
    ]);

    const { results } = await service.search('venom');
    const byId = new Map(results.map((item) => [item.tmdbId, item]));

    expect(byId.get(200)).toMatchObject({ isImported: true, alternativeTitles: ['Venom 1'] });
    expect(byId.get(300)).toMatchObject({ isImported: false, alternativeTitles: null });
  });

  it('keeps the not-in-catalog mark on a title whose import never finished', async () => {
    metadataPort.searchMulti.mockResolvedValue([providerTitle(240)]);
    mediaRepository.findManyByTmdbIds.mockResolvedValue([
      {
        id: 'stub',
        tmdbId: 240,
        type: MediaType.MOVIE,
        alternativeTitles: null,
        ingestionStatus: IngestionStatus.IMPORTING,
      },
    ]);

    const { results } = await service.search('jackie chan');

    expect(results.find((item) => item.tmdbId === 240)).toMatchObject({ isImported: false });
  });

  it('caps the merged list', async () => {
    mediaRepository.search.mockResolvedValue(
      Array.from({ length: SEARCH_CONFIG.RESULTS_LIMIT }, (_, index) =>
        localTitle({ id: `l${index}`, tmdbId: index + 1 }),
      ),
    );
    metadataPort.searchMulti.mockResolvedValue(
      Array.from({ length: 30 }, (_, index) => providerTitle(1000 + index)),
    );

    const { results } = await service.search('movie');

    expect(results).toHaveLength(SEARCH_CONFIG.MERGED_RESULTS_LIMIT);
  });

  it('reads the year from a missing release date as null', async () => {
    metadataPort.searchMulti.mockResolvedValue([providerTitle(200, { releaseDate: null })]);

    const { results } = await service.search('movie');

    expect(results[0].year).toBeNull();
  });

  it('keeps catalog results when TMDB fails', async () => {
    mediaRepository.search.mockResolvedValue([localTitle()]);
    metadataPort.searchMulti.mockRejectedValue(new Error('TMDB unavailable'));

    await expect(shownKeys('local')).resolves.toEqual(['local:100']);
  });

  it('keeps TMDB results when the catalog search fails in the database', async () => {
    mediaRepository.search.mockRejectedValue(new DatabaseException('db down'));
    metadataPort.searchMulti.mockResolvedValue([providerTitle(200)]);

    await expect(shownKeys('movie')).resolves.toEqual(['tmdb:200']);
  });

  it('keeps every result when looking up imported TMDB titles fails in the database', async () => {
    mediaRepository.search.mockResolvedValue([localTitle()]);
    metadataPort.searchMulti.mockResolvedValue([providerTitle(200)]);
    mediaRepository.findManyByTmdbIds.mockRejectedValue(new DatabaseException('db down'));

    const { results } = await service.search('movie');

    expect(results.map((item) => item.tmdbId)).toEqual(expect.arrayContaining([100, 200]));
    expect(results.find((item) => item.tmdbId === 200)).toMatchObject({ isImported: false });
  });

  it('ranks every TMDB result before cutting the list, not only the first ten', async () => {
    metadataPort.searchMulti.mockResolvedValue(
      Array.from({ length: 20 }, (_, index) => providerTitle(1000 + index, { voteCount: 10 })),
    );
    classifyAs({ 'movie:1015': titleMatchFixture() });

    const { results } = await service.search('movie');

    expect(results[0].tmdbId).toBe(1015);
  });

  it('ranks TMDB titles as provider matches when classifying them fails in the database', async () => {
    metadataPort.searchMulti.mockResolvedValue([providerTitle(200)]);
    titleMatchPort.classify.mockRejectedValue(new DatabaseException('db down'));

    const { results } = await service.search('movie');

    expect(results[0].match.tier).toBe(TitleMatchTier.PROVIDER);
  });

  it('returns nothing when the catalog search fails unexpectedly', async () => {
    mediaRepository.search.mockRejectedValue(new Error('boom'));
    metadataPort.searchMulti.mockResolvedValue([providerTitle(200)]);

    await expect(service.search('movie')).resolves.toEqual({
      query: 'movie',
      searchedAs: null,
      results: [],
    });
  });

  it('marks every result with its source', async () => {
    mediaRepository.search.mockResolvedValue([localTitle()]);
    metadataPort.searchMulti.mockResolvedValue([providerTitle(200)]);

    const { results } = await service.search('movie');

    expect(new Set(results.map((item) => item.source))).toEqual(
      new Set([SEARCH_SOURCE.LOCAL, SEARCH_SOURCE.TMDB]),
    );
  });
});
