import { Test, TestingModule } from '@nestjs/testing';
import { Job } from 'bullmq';

import { MediaType } from '@/common/enums/media-type.enum';

import { LINK_PENDING_IMPORTS_SWEEP } from '@/modules/user-media/public';
import { ResolveImportDispatcherPipeline } from '@/modules/user-media/application/pipelines/resolve-import-dispatcher.pipeline';
import { ResolveImportItemPipeline } from '@/modules/user-media/application/pipelines/resolve-import-item.pipeline';
import { IngestionJob } from '@/modules/ingestion/ingestion.constants';
import { STUCK_IMPORTS_SWEEP } from '@/modules/catalog/public';
import {
  PersonDocumentBackfillService,
  PersonStubService,
  PersonSyncService,
} from '@/modules/people/public';
import { PERSON_FETCH_MODE } from '@/modules/shared/contracts';
import { destroyTraktRateLimiter } from '@/modules/trakt/infrastructure/adapters/base-trakt-http';
import { BackfillAltTitlesPipeline } from '../pipelines/backfill-alt-titles.pipeline';
import { BackfillEpisodeDetailsPipeline } from '../pipelines/backfill-episode-details.pipeline';
import { RefreshEpisodeTextsPipeline } from '../pipelines/refresh-episode-texts.pipeline';
import { BackfillImdbPipeline } from '../pipelines/backfill-imdb.pipeline';
import { TitleStillsBackfillPipeline } from '../pipelines/title-stills-backfill.pipeline';

import { BackfillWorker } from './backfill.worker';

afterAll(() => {
  destroyTraktRateLimiter();
});

describe('BackfillWorker', () => {
  let worker: BackfillWorker;
  let backfillAltTitlesPipeline: any;
  let backfillEpisodeDetailsPipeline: any;
  let refreshEpisodeTextsPipeline: { processItem: jest.Mock };
  let backfillImdbPipeline: any;
  let titleStillsBackfillPipeline: { processItem: jest.Mock };
  let resolveImportDispatcherPipeline: any;
  let resolveImportItemPipeline: any;
  let linkPendingImportsSweeper: any;
  let stuckImportsSweep: { execute: jest.Mock };
  let personSync: { syncPerson: jest.Mock };
  let personStubs: { backfillFromCatalog: jest.Mock };
  let personDocs: { backfill: jest.Mock };

  beforeEach(async () => {
    backfillAltTitlesPipeline = {
      processItem: jest.fn().mockResolvedValue(undefined),
    };

    backfillEpisodeDetailsPipeline = {
      processItem: jest.fn().mockResolvedValue(undefined),
    };

    refreshEpisodeTextsPipeline = {
      processItem: jest.fn().mockResolvedValue(undefined),
    };

    backfillImdbPipeline = {
      processItem: jest.fn().mockResolvedValue(undefined),
    };

    titleStillsBackfillPipeline = {
      processItem: jest.fn().mockResolvedValue(undefined),
    };

    resolveImportDispatcherPipeline = {
      execute: jest.fn().mockResolvedValue(undefined),
    };

    resolveImportItemPipeline = {
      execute: jest.fn().mockResolvedValue(undefined),
    };

    linkPendingImportsSweeper = {
      execute: jest.fn().mockResolvedValue({ linked: 0, timedOut: 0 }),
    };

    stuckImportsSweep = {
      execute: jest.fn().mockResolvedValue({ checked: 2, requeued: 1, failed: 1 }),
    };

    personSync = { syncPerson: jest.fn().mockResolvedValue(undefined) };
    personStubs = { backfillFromCatalog: jest.fn().mockResolvedValue(undefined) };
    personDocs = { backfill: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BackfillWorker,
        { provide: BackfillAltTitlesPipeline, useValue: backfillAltTitlesPipeline },
        { provide: BackfillEpisodeDetailsPipeline, useValue: backfillEpisodeDetailsPipeline },
        { provide: RefreshEpisodeTextsPipeline, useValue: refreshEpisodeTextsPipeline },
        { provide: BackfillImdbPipeline, useValue: backfillImdbPipeline },
        { provide: TitleStillsBackfillPipeline, useValue: titleStillsBackfillPipeline },
        {
          provide: ResolveImportDispatcherPipeline,
          useValue: resolveImportDispatcherPipeline,
        },
        {
          provide: ResolveImportItemPipeline,
          useValue: resolveImportItemPipeline,
        },
        { provide: LINK_PENDING_IMPORTS_SWEEP, useValue: linkPendingImportsSweeper },
        { provide: STUCK_IMPORTS_SWEEP, useValue: stuckImportsSweep },
        { provide: PersonSyncService, useValue: personSync },
        { provide: PersonStubService, useValue: personStubs },
        { provide: PersonDocumentBackfillService, useValue: personDocs },
      ],
    }).compile();

    worker = module.get<BackfillWorker>(BackfillWorker);
  });

  describe('process - BACKFILL_ALT_TITLES_ITEM', () => {
    it('should route to backfillAltTitlesPipeline.processItem()', async () => {
      const job = {
        name: IngestionJob.BACKFILL_ALT_TITLES_ITEM,
        data: {
          mediaItemId: 'item-1',
          tmdbId: 550,
          type: MediaType.MOVIE,
          title: 'Test Movie',
          originalTitle: 'Original Test',
        },
        id: 'alt-titles-1',
      } as Job;

      await worker.process(job);

      expect(backfillAltTitlesPipeline.processItem).toHaveBeenCalledWith({
        mediaItemId: 'item-1',
        tmdbId: 550,
        type: MediaType.MOVIE,
        title: 'Test Movie',
        originalTitle: 'Original Test',
      });
    });
  });

  describe('process - BACKFILL_TITLE_STILLS_ITEM', () => {
    it('should route to titleStillsBackfillPipeline.processItem()', async () => {
      const title = { mediaItemId: 'item-1', tmdbId: 550, type: MediaType.MOVIE };

      await worker.process({
        name: IngestionJob.BACKFILL_TITLE_STILLS_ITEM,
        data: title,
        id: 'title-stills-1',
      } as Job);

      expect(titleStillsBackfillPipeline.processItem).toHaveBeenCalledWith(title);
    });
  });

  describe('process - BACKFILL_EPISODE_DETAILS_ITEM', () => {
    it('should route to backfillEpisodeDetailsPipeline.processItem()', async () => {
      const job = {
        name: IngestionJob.BACKFILL_EPISODE_DETAILS_ITEM,
        data: { showId: 'show-1', tmdbId: 1399 },
        id: 'episode-details-1',
      } as Job;

      await worker.process(job);

      expect(backfillEpisodeDetailsPipeline.processItem).toHaveBeenCalledWith({
        showId: 'show-1',
        tmdbId: 1399,
      });
    });
  });

  describe('process - REFRESH_EPISODE_TEXTS_ITEM', () => {
    it('routes to the episode texts refresh with the change cutoff', async () => {
      const job = {
        name: IngestionJob.REFRESH_EPISODE_TEXTS_ITEM,
        data: { showId: 'show-1', tmdbId: 45790, changedSince: '2026-12-13T04:50:00.000Z' },
        id: 'episode-texts-1',
      } as Job;

      await worker.process(job);

      expect(refreshEpisodeTextsPipeline.processItem).toHaveBeenCalledWith({
        showId: 'show-1',
        tmdbId: 45790,
        changedSince: '2026-12-13T04:50:00.000Z',
      });
    });
  });

  describe('process - BACKFILL_IMDB_ITEM', () => {
    it('should route to backfillImdbPipeline.processItem()', async () => {
      const job = {
        name: IngestionJob.BACKFILL_IMDB_ITEM,
        data: { tmdbId: 100 },
        id: 'imdb-1',
      } as Job;

      await worker.process(job);

      expect(backfillImdbPipeline.processItem).toHaveBeenCalledWith(100, 'imdb-1');
    });
  });

  describe('process - LINK_PENDING_IMPORTS', () => {
    it('should route to linkPendingImportsSweeper.execute()', async () => {
      const job = { name: IngestionJob.LINK_PENDING_IMPORTS, data: {}, id: 'sweep-1' } as Job;

      await worker.process(job);

      expect(linkPendingImportsSweeper.execute).toHaveBeenCalledTimes(1);
    });
  });

  describe('process - RECOVER_STUCK_IMPORTS', () => {
    it('runs the stuck import sweep and keeps its counts as the job result', async () => {
      const job = { name: IngestionJob.RECOVER_STUCK_IMPORTS, data: {}, id: 'sweep-2' } as Job;

      await expect(worker.process(job)).resolves.toEqual({ checked: 2, requeued: 1, failed: 1 });
    });
  });

  describe('process - people jobs', () => {
    it('syncs one person from TMDB in background mode', async () => {
      const job = {
        name: IngestionJob.SYNC_PERSON,
        data: { tmdbId: 17419, reason: 'scheduled' },
        id: 'sync-person_17419_20261209',
      } as Job;

      await worker.process(job);

      expect(personSync.syncPerson).toHaveBeenCalledWith(17419, PERSON_FETCH_MODE.BACKGROUND);
    });

    it('backfills person stubs from stored title credits and keeps the counts as the result', async () => {
      personStubs.backfillFromCatalog.mockResolvedValue({ titles: 3, stubs: 12 });
      const job = { name: IngestionJob.BACKFILL_PERSON_STUBS, data: {}, id: 'stubs-1' } as Job;

      await expect(worker.process(job)).resolves.toEqual({ titles: 3, stubs: 12 });

      expect(personStubs.backfillFromCatalog).toHaveBeenCalledTimes(1);
    });

    it('backfills person documents from the saved cursor and saves the next one in the job', async () => {
      const updateData = jest.fn().mockResolvedValue(undefined);
      personDocs.backfill.mockImplementation(async (cursor) => {
        await cursor.saveCursor('person-9');
        return { people: 9, written: 8, tooLarge: 1 };
      });
      const job = {
        name: IngestionJob.BACKFILL_PERSON_DOCS,
        data: { afterPersonId: 'person-4' },
        id: 'docs-1',
        updateData,
      } as unknown as Job;

      await expect(worker.process(job)).resolves.toEqual({ people: 9, written: 8, tooLarge: 1 });

      expect(personDocs.backfill).toHaveBeenCalledWith(
        expect.objectContaining({ afterPersonId: 'person-4' }),
      );
      expect(updateData).toHaveBeenCalledWith({ afterPersonId: 'person-9' });
    });
  });

  describe('unknown job types', () => {
    it('should log warning for unknown job type', async () => {
      const job = { name: 'UNKNOWN_BACKFILL_JOB' as any, data: {}, id: 'unknown-1' } as Job;
      const loggerSpy = jest.spyOn((worker as any).logger, 'warn');

      await worker.process(job);

      expect(loggerSpy).toHaveBeenCalledWith({
        message: 'Unknown backfill job type',
        jobId: 'unknown-1',
        jobName: 'UNKNOWN_BACKFILL_JOB',
      });
    });
  });

  describe('error handling', () => {
    it('should log and rethrow errors', async () => {
      const error = new Error('Pipeline failed');
      backfillImdbPipeline.processItem.mockRejectedValue(error);

      const job = {
        name: IngestionJob.BACKFILL_IMDB_ITEM,
        data: { tmdbId: 100 },
        id: 'err-1',
      } as Job;

      await expect(worker.process(job)).rejects.toThrow(error);
    });
  });
});
