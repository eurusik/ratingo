import { Test } from '@nestjs/testing';

import { MediaType } from '@/common/enums/media-type.enum';
import { type NormalizedMedia } from '@/modules/ingestion/domain/models/normalized-media.model';
import { ENGLISH_TITLES_REPOSITORY } from '@/modules/ingestion/domain/repositories/english-titles.repository.interface';
import { TmdbAdapter } from '@/modules/tmdb/public';

import { EnglishTitleService } from './english-title.service';

const media = (overrides: Partial<NormalizedMedia> = {}): NormalizedMedia =>
  ({
    type: MediaType.SHOW,
    title: 'Магічна битва',
    originalTitle: '呪術廻戦',
    externalIds: { tmdbId: 95479 },
    ...overrides,
  }) as NormalizedMedia;

describe('EnglishTitleService', () => {
  let service: EnglishTitleService;
  let hasEnglishTitle: jest.Mock;
  let getEnglishTitle: jest.Mock;

  beforeEach(async () => {
    hasEnglishTitle = jest.fn().mockResolvedValue(false);
    getEnglishTitle = jest.fn().mockResolvedValue('JUJUTSU KAISEN');
    const module = await Test.createTestingModule({
      providers: [
        EnglishTitleService,
        { provide: ENGLISH_TITLES_REPOSITORY, useValue: { hasEnglishTitle } },
        { provide: TmdbAdapter, useValue: { translations: { getEnglishTitle } } },
      ],
    }).compile();
    service = module.get(EnglishTitleService);
  });

  it('asks TMDB once for a non-Latin original without a stored English title', async () => {
    await expect(service.attach(media())).resolves.toMatchObject({
      englishTitle: 'JUJUTSU KAISEN',
    });
    expect(hasEnglishTitle).toHaveBeenCalledWith(MediaType.SHOW, 95479);
    expect(getEnglishTitle).toHaveBeenCalledWith(95479, MediaType.SHOW);
  });

  it('asks nothing for a Latin original', async () => {
    await service.attach(media({ originalTitle: 'Tulsa King' }));

    expect(hasEnglishTitle).not.toHaveBeenCalled();
    expect(getEnglishTitle).not.toHaveBeenCalled();
  });

  it('asks TMDB nothing when an English title is already stored', async () => {
    hasEnglishTitle.mockResolvedValue(true);

    const result = await service.attach(media());

    expect(getEnglishTitle).not.toHaveBeenCalled();
    expect(result.englishTitle).toBeUndefined();
  });

  it('keeps the sync going when the lookup fails', async () => {
    getEnglishTitle.mockRejectedValue(new Error('TMDB down'));

    await expect(service.attach(media())).resolves.toEqual(media());
  });
});
