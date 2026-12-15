import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { MediaType } from '@/common/enums/media-type.enum';
import {
  MovieNotFoundError,
  ShowNotFoundError,
} from '@/modules/catalog/domain/errors/catalog.errors';
import { type ITitleLookupRepository } from '@/modules/catalog/domain/repositories/title-lookup.repository.interface';
import { type TitleSlugMatch } from '@/modules/catalog/domain/types/title-resolution.types';

import { TitleResolutionService } from './title-resolution.service';

const titleMatch = (overrides: Partial<TitleSlugMatch> = {}): TitleSlugMatch => ({
  slug: 'pryhody-dzheki-chana',
  tmdbId: 240,
  title: 'Пригоди Джекі Чана',
  ingestionStatus: IngestionStatus.READY,
  ...overrides,
});

function setup(lookup: Partial<jest.Mocked<ITitleLookupRepository>> = {}) {
  const titles: jest.Mocked<ITitleLookupRepository> = {
    findBySlug: jest.fn().mockResolvedValue(null),
    findByTmdbId: jest.fn().mockResolvedValue(null),
    findReadySlugByOriginalTitle: jest.fn().mockResolvedValue(null),
    ...lookup,
  };
  return { service: new TitleResolutionService(titles), titles };
}

describe('TitleResolutionService', () => {
  it('returns the slug of a ready title', async () => {
    const { service } = setup({ findBySlug: jest.fn().mockResolvedValue(titleMatch()) });

    await expect(service.resolve(MediaType.SHOW, 'pryhody-dzheki-chana')).resolves.toEqual({
      status: 'ready',
      slug: 'pryhody-dzheki-chana',
    });
  });

  it.each([IngestionStatus.IMPORTING, IngestionStatus.FAILED])(
    'reports a %s title as pending so the page can finish its import',
    async (ingestionStatus) => {
      const { service } = setup({
        findBySlug: jest.fn().mockResolvedValue(titleMatch({ ingestionStatus })),
      });

      await expect(service.resolve(MediaType.SHOW, 'pryhody-dzheki-chana')).resolves.toEqual({
        status: 'pending',
        slug: 'pryhody-dzheki-chana',
        tmdbId: 240,
        title: 'Пригоди Джекі Чана',
      });
    },
  );

  it('redirects a tmdb fallback slug to the title it became', async () => {
    const { service, titles } = setup({
      findByTmdbId: jest.fn().mockResolvedValue(titleMatch({ slug: 'bozhi-krapli-306121' })),
    });

    await expect(service.resolve(MediaType.SHOW, 'tmdb-306121')).resolves.toEqual({
      status: 'ready',
      slug: 'bozhi-krapli-306121',
    });
    expect(titles.findByTmdbId).toHaveBeenCalledWith(MediaType.SHOW, 306121);
  });

  it('redirects a legacy English slug through the original title', async () => {
    const { service, titles } = setup({
      findReadySlugByOriginalTitle: jest.fn().mockResolvedValue('pochatok'),
    });

    await expect(service.resolve(MediaType.MOVIE, 'inception')).resolves.toEqual({
      status: 'ready',
      slug: 'pochatok',
    });
    expect(titles.findByTmdbId).not.toHaveBeenCalled();
    expect(titles.findReadySlugByOriginalTitle).toHaveBeenCalledWith(MediaType.MOVIE, 'inception');
  });

  it('prefers an exact slug over the legacy lookups', async () => {
    const { service, titles } = setup({
      findBySlug: jest.fn().mockResolvedValue(titleMatch({ slug: 'tmdb-72976' })),
    });

    await service.resolve(MediaType.SHOW, 'tmdb-72976');

    expect(titles.findByTmdbId).not.toHaveBeenCalled();
    expect(titles.findReadySlugByOriginalTitle).not.toHaveBeenCalled();
  });

  it.each([
    [MediaType.MOVIE, MovieNotFoundError],
    [MediaType.SHOW, ShowNotFoundError],
  ])('throws the %s not-found error when nothing matches', async (type, errorClass) => {
    const { service } = setup();

    await expect(service.resolve(type, 'fill')).rejects.toBeInstanceOf(errorClass);
  });
});
