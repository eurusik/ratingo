import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { MediaType } from '@/common/enums/media-type.enum';
import {
  type IImportJobPort,
  IMPORT_JOB_STATE,
  type ImportJobState,
} from '@/modules/catalog/domain/ports/import-job.port';
import { type IMediaRepository } from '@/modules/catalog/domain/repositories/media.repository.interface';

import { type IClockPort } from '@/modules/shared/clock';

import { StuckImportsSweep } from './stuck-imports-sweep.service';

const show = (tmdbId: number) => ({ id: `show-${tmdbId}`, tmdbId, type: MediaType.SHOW });

function setup(states: Record<number, ImportJobState>) {
  const mediaRepository = {
    findStuckImports: jest.fn().mockResolvedValue(Object.keys(states).map(Number).map(show)),
    updateIngestionStatus: jest.fn().mockResolvedValue(undefined),
  };
  const importJobs = {
    getImportJobState: jest.fn((tmdbId: number) => Promise.resolve(states[tmdbId])),
    queueImport: jest.fn().mockResolvedValue({ jobId: 'job' }),
  };
  const clock = { now: () => new Date('2026-12-15T10:00:00Z') };
  const sweep = new StuckImportsSweep(
    mediaRepository as unknown as IMediaRepository,
    importJobs as unknown as IImportJobPort,
    clock as unknown as IClockPort,
  );
  return { sweep, mediaRepository, importJobs };
}

describe('StuckImportsSweep', () => {
  it('re-queues a stuck title that has no import job', async () => {
    const { sweep, importJobs, mediaRepository } = setup({ 240: IMPORT_JOB_STATE.NONE });

    await expect(sweep.execute()).resolves.toEqual({
      checked: 1,
      requeued: 1,
      failed: 0,
      errors: 0,
    });
    expect(importJobs.queueImport).toHaveBeenCalledWith(240, MediaType.SHOW);
    expect(mediaRepository.updateIngestionStatus).not.toHaveBeenCalled();
  });

  it('leaves a title alone while its import job is still running', async () => {
    const { sweep, importJobs, mediaRepository } = setup({ 1396: IMPORT_JOB_STATE.ACTIVE });

    await expect(sweep.execute()).resolves.toEqual({
      checked: 1,
      requeued: 0,
      failed: 0,
      errors: 0,
    });
    expect(importJobs.queueImport).not.toHaveBeenCalled();
    expect(mediaRepository.updateIngestionStatus).not.toHaveBeenCalled();
  });

  it('marks a title failed when its last import job failed instead of retrying it forever', async () => {
    const { sweep, importJobs, mediaRepository } = setup({ 322639: IMPORT_JOB_STATE.FAILED });

    await expect(sweep.execute()).resolves.toEqual({
      checked: 1,
      requeued: 0,
      failed: 1,
      errors: 0,
    });
    expect(mediaRepository.updateIngestionStatus).toHaveBeenCalledWith(
      322639,
      MediaType.SHOW,
      IngestionStatus.FAILED,
      { preserveReady: true },
    );
    expect(importJobs.queueImport).not.toHaveBeenCalled();
  });

  it('handles every stuck title in one run', async () => {
    const { sweep } = setup({
      1: IMPORT_JOB_STATE.NONE,
      2: IMPORT_JOB_STATE.ACTIVE,
      3: IMPORT_JOB_STATE.FAILED,
      4: IMPORT_JOB_STATE.NONE,
    });

    await expect(sweep.execute()).resolves.toEqual({
      checked: 4,
      requeued: 2,
      failed: 1,
      errors: 0,
    });
  });

  it('only looks at titles nobody touched for ten minutes', async () => {
    const { sweep, mediaRepository } = setup({});

    await sweep.execute();

    expect(mediaRepository.findStuckImports).toHaveBeenCalledWith({
      untouchedSince: new Date('2026-12-15T09:50:00Z'),
      limit: 100,
    });
  });

  it('keeps going when one title cannot be recovered', async () => {
    const { sweep, importJobs } = setup({ 1: IMPORT_JOB_STATE.NONE, 2: IMPORT_JOB_STATE.NONE });
    importJobs.queueImport.mockRejectedValueOnce(new Error('redis down'));

    await expect(sweep.execute()).resolves.toEqual({
      checked: 2,
      requeued: 1,
      failed: 0,
      errors: 1,
    });
  });

  it('does not mark a title failed when a new import started after the first look', async () => {
    const { sweep, importJobs, mediaRepository } = setup({ 240: IMPORT_JOB_STATE.FAILED });
    importJobs.getImportJobState
      .mockResolvedValueOnce(IMPORT_JOB_STATE.FAILED)
      .mockResolvedValueOnce(IMPORT_JOB_STATE.ACTIVE);

    await expect(sweep.execute()).resolves.toEqual({
      checked: 1,
      requeued: 0,
      failed: 0,
      errors: 0,
    });
    expect(mediaRepository.updateIngestionStatus).not.toHaveBeenCalled();
  });
});
