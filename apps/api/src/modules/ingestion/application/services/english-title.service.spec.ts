import { Test } from '@nestjs/testing';

import { MediaType } from '@/common/enums/media-type.enum';
import { SourceValuesService } from '@/modules/fixes/public';
import { type NormalizedMedia } from '@/modules/ingestion/domain/models/normalized-media.model';
import {
  ENGLISH_TITLES_REPOSITORY,
  type StoredEnglishTitle,
} from '@/modules/ingestion/domain/repositories/english-titles.repository.interface';
import { CLOCK_PORT } from '@/modules/shared/clock';
import { TmdbAdapter } from '@/modules/tmdb/public';

import { EnglishTitleService } from './english-title.service';

const NOW = new Date('2026-12-20T08:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;
const STORED_TITLE = { mediaItemId: 'm1', type: MediaType.SHOW, tmdbId: 95479 };

const media = (overrides: Partial<NormalizedMedia> = {}): NormalizedMedia =>
  ({
    type: MediaType.SHOW,
    title: 'Магічна битва',
    originalTitle: '呪術廻戦',
    externalIds: { tmdbId: 95479 },
    ...overrides,
  }) as NormalizedMedia;

const stored = (overrides: Partial<StoredEnglishTitle> = {}): StoredEnglishTitle => ({
  mediaItemId: 'm1',
  englishTitle: null,
  originalTitle: '呪術廻戦',
  checkedAt: null,
  ...overrides,
});

describe('EnglishTitleService', () => {
  let service: EnglishTitleService;
  let findStoredEnglishTitle: jest.Mock;
  let saveEnglishTitle: jest.Mock;
  let getEnglishTitle: jest.Mock;
  let sourceTitles: Map<string, string>;

  beforeEach(async () => {
    sourceTitles = new Map();
    findStoredEnglishTitle = jest.fn().mockResolvedValue(null);
    saveEnglishTitle = jest.fn().mockResolvedValue(undefined);
    getEnglishTitle = jest.fn().mockResolvedValue('JUJUTSU KAISEN');
    const module = await Test.createTestingModule({
      providers: [
        EnglishTitleService,
        {
          provide: ENGLISH_TITLES_REPOSITORY,
          useValue: { findStoredEnglishTitle, saveEnglishTitle },
        },
        { provide: TmdbAdapter, useValue: { translations: { getEnglishTitle } } },
        {
          provide: SourceValuesService,
          useValue: { findOriginalTitles: () => Promise.resolve(sourceTitles) },
        },
        { provide: CLOCK_PORT, useValue: { now: () => NOW } },
      ],
    }).compile();
    service = module.get(EnglishTitleService);
  });

  it('asks TMDB for a new title with a non-Latin original and saves no check yet', async () => {
    await expect(service.attach(media())).resolves.toMatchObject({
      englishTitle: 'JUJUTSU KAISEN',
    });
    expect(findStoredEnglishTitle).toHaveBeenCalledWith(MediaType.SHOW, 95479);
    expect(getEnglishTitle).toHaveBeenCalledWith(95479, MediaType.SHOW);
    expect(saveEnglishTitle).not.toHaveBeenCalled();
  });

  it('marks a stored title checked after asking, even when TMDB has no English title', async () => {
    findStoredEnglishTitle.mockResolvedValue(stored());
    getEnglishTitle.mockResolvedValue(null);

    const result = await service.attach(media());

    expect(saveEnglishTitle).toHaveBeenCalledWith(STORED_TITLE, null, NOW);
    expect(result.englishTitle).toBeUndefined();
  });

  it.each([
    ['a Latin original', { originalTitle: 'Tulsa King' }],
    ['an original equal to the title', { title: 'Слуга народу', originalTitle: ' слуга народу ' }],
    ['no original', { originalTitle: null }],
    ['an English title from the source', { englishTitle: 'Squid Game' }],
  ])('asks nothing for %s', async (_, overrides) => {
    await service.attach(media(overrides));

    expect(findStoredEnglishTitle).not.toHaveBeenCalled();
    expect(getEnglishTitle).not.toHaveBeenCalled();
  });

  it('asks TMDB nothing when an English title is already stored', async () => {
    findStoredEnglishTitle.mockResolvedValue(stored({ englishTitle: 'JUJUTSU KAISEN' }));

    const result = await service.attach(media());

    expect(getEnglishTitle).not.toHaveBeenCalled();
    expect(result.englishTitle).toBeUndefined();
  });

  it('asks TMDB nothing while the last check of the same original is fresh', async () => {
    findStoredEnglishTitle.mockResolvedValue(
      stored({ checkedAt: new Date(NOW.getTime() - 2 * DAY_MS) }),
    );

    await service.attach(media());

    expect(getEnglishTitle).not.toHaveBeenCalled();
    expect(saveEnglishTitle).not.toHaveBeenCalled();
  });

  describe('when a moderator changed the original title', () => {
    beforeEach(() => {
      findStoredEnglishTitle.mockResolvedValue(stored({ originalTitle: 'Наша', checkedAt: NOW }));
    });

    it('asks TMDB nothing while its own original is the checked one', async () => {
      sourceTitles.set('m1', '呪術廻戦');

      await service.attach(media());

      expect(getEnglishTitle).not.toHaveBeenCalled();
    });

    it('asks again when TMDB has another original now', async () => {
      sourceTitles.set('m1', '呪術');

      await service.attach(media());

      expect(getEnglishTitle).toHaveBeenCalledTimes(1);
    });
  });

  it.each([
    [
      'the check is older than the recheck period',
      stored({ checkedAt: new Date(NOW.getTime() - 31 * DAY_MS) }),
    ],
    ['the original changed since the check', stored({ originalTitle: '呪術', checkedAt: NOW })],
  ])('asks again when %s', async (_, row) => {
    findStoredEnglishTitle.mockResolvedValue(row);

    await service.attach(media());

    expect(getEnglishTitle).toHaveBeenCalledTimes(1);
    expect(saveEnglishTitle).toHaveBeenCalledWith(STORED_TITLE, 'JUJUTSU KAISEN', NOW);
  });

  it('keeps the sync going and marks nothing when the lookup fails', async () => {
    findStoredEnglishTitle.mockResolvedValue(stored());
    getEnglishTitle.mockRejectedValue(new Error('TMDB down'));

    await expect(service.attach(media())).resolves.toEqual(media());
    expect(saveEnglishTitle).not.toHaveBeenCalled();
  });
});
