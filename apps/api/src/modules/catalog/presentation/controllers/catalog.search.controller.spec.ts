import { Test, TestingModule } from '@nestjs/testing';

import { MediaType } from '@/common/enums/media-type.enum';

import { CatalogImportService } from '@/modules/catalog/application/services/catalog-import.service';
import { CatalogSearchService } from '@/modules/catalog/application/services/catalog-search.service';
import { TitleResolutionService } from '@/modules/catalog/application/services/title-resolution.service';
import { SEARCH_SOURCE } from '@/modules/catalog/domain/types/search.types';
import { TitleMatchTier } from '@/modules/shared/title-search';
import { titleMatchFixture } from '@/modules/shared/title-search/testing';

import { CatalogSearchController } from './catalog.search.controller';

describe('CatalogSearchController', () => {
  let controller: CatalogSearchController;

  const catalogSearchService = {
    search: jest.fn(),
  };

  const catalogImportService = {
    importMedia: jest.fn(),
    getImportJobStatus: jest.fn(),
  };

  const titleResolutionService = {
    resolve: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CatalogSearchController],
      providers: [
        { provide: CatalogSearchService, useValue: catalogSearchService },
        { provide: CatalogImportService, useValue: catalogImportService },
        { provide: TitleResolutionService, useValue: titleResolutionService },
      ],
    }).compile();

    controller = module.get(CatalogSearchController);
    jest.clearAllMocks();
  });

  describe('search', () => {
    it('should call service and map results to DTO', async () => {
      const domainResult = {
        query: 'matrix',
        results: [
          {
            source: SEARCH_SOURCE.LOCAL,
            type: MediaType.MOVIE,
            id: 'uuid-1',
            slug: 'the-matrix',
            tmdbId: 603,
            title: 'The Matrix',
            originalTitle: 'The Matrix',
            year: 1999,
            posterPath: '/poster.jpg',
            rating: 8.7,
            alternativeTitles: null,
            match: titleMatchFixture(),
          },
          {
            source: SEARCH_SOURCE.TMDB,
            type: MediaType.MOVIE,
            tmdbId: 604,
            title: 'Matrix Reloaded',
            originalTitle: 'The Matrix Reloaded',
            year: 2003,
            posterPath: '/poster2.jpg',
            rating: 7.0,
            isImported: false,
            alternativeTitles: null,
            match: titleMatchFixture({ tier: TitleMatchTier.PREFIX }),
          },
        ],
      };
      catalogSearchService.search.mockResolvedValue(domainResult);

      const result = await controller.search('matrix');

      expect(catalogSearchService.search).toHaveBeenCalledWith('matrix');

      expect(result.results.map((item) => item.tmdbId)).toEqual([603, 604]);
      expect(result.local[0].isImported).toBe(true);
      expect(result.local[0].poster).toEqual({
        thumb: 'https://image.tmdb.org/t/p/w154/poster.jpg',
        small: 'https://image.tmdb.org/t/p/w342/poster.jpg',
        medium: 'https://image.tmdb.org/t/p/w500/poster.jpg',
        large: 'https://image.tmdb.org/t/p/w780/poster.jpg',
        original: 'https://image.tmdb.org/t/p/original/poster.jpg',
      });

      expect(result.tmdb[0].isImported).toBe(false);
      expect(result.tmdb[0].poster).toBeDefined();
    });

    it('should use the first value when query is repeated (array)', async () => {
      catalogSearchService.search.mockResolvedValue({ query: 'a', results: [] });

      await controller.search(['a', 'b']);

      expect(catalogSearchService.search).toHaveBeenCalledWith('a');
    });

    it('should return empty arrays for empty query', async () => {
      catalogSearchService.search.mockResolvedValue({ query: '', results: [] });

      const result = await controller.search('');

      expect(result).toEqual({ query: '', results: [], local: [], tmdb: [] });
    });
  });

  describe('resolveTitle', () => {
    it('passes the type and slug to the resolver', async () => {
      titleResolutionService.resolve.mockResolvedValue({ status: 'ready', slug: 'pochatok' });

      await expect(
        controller.resolveTitle({ type: MediaType.MOVIE, slug: 'inception' }),
      ).resolves.toEqual({ status: 'ready', slug: 'pochatok' });
      expect(titleResolutionService.resolve).toHaveBeenCalledWith(MediaType.MOVIE, 'inception');
    });
  });
});
