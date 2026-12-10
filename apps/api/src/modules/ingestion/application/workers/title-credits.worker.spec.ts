import { Logger } from '@nestjs/common';

import { TitleCreditsWorker } from './title-credits.worker';

const job = (name: string, data: object, attemptsMade = 0) =>
  ({ id: 'job-1', name, data, attemptsMade, opts: { attempts: 3 } }) as never;

function build() {
  const refresh = {
    refresh: jest.fn().mockResolvedValue({ outcome: 'stored', castRows: 3, crewRows: 2 }),
  };
  const backfill = { dispatch: jest.fn().mockResolvedValue({ titlesQueued: 7 }) };
  return { refresh, backfill, worker: new TitleCreditsWorker(refresh as never, backfill as never) };
}

describe('TitleCreditsWorker', () => {
  afterEach(() => jest.restoreAllMocks());

  it('refreshes the credits of one title and keeps the outcome on the job', async () => {
    const { refresh, worker } = build();

    await expect(
      worker.process(job('refresh-title-credits', { mediaItemId: 'media-1' })),
    ).resolves.toEqual({ outcome: 'stored', castRows: 3, crewRows: 2 });
    expect(refresh.refresh).toHaveBeenCalledWith('media-1');
  });

  it('runs the backfill and keeps its counts on the job', async () => {
    const { backfill, worker } = build();

    await expect(worker.process(job('backfill-title-credits', {}))).resolves.toEqual({
      titlesQueued: 7,
    });
    expect(backfill.dispatch).toHaveBeenCalledTimes(1);
  });

  it('warns on a failure that will be retried and rethrows it', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { refresh, worker } = build();
    refresh.refresh.mockRejectedValue(new Error('TMDB 503'));

    await expect(
      worker.process(job('refresh-title-credits', { mediaItemId: 'media-1' }, 0)),
    ).rejects.toThrow('TMDB 503');
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'ingestion.title_credits.job_failed',
        mediaItemId: 'media-1',
        attempt: 1,
        reason: 'TMDB 503',
      }),
    );
    expect(error).not.toHaveBeenCalled();
  });

  it('logs an error once the last attempt fails', async () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { refresh, worker } = build();
    refresh.refresh.mockRejectedValue(new Error('TMDB 503'));

    await expect(
      worker.process(job('refresh-title-credits', { mediaItemId: 'media-1' }, 2)),
    ).rejects.toThrow('TMDB 503');
    expect(error).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'ingestion.title_credits.job_failed', attempt: 3 }),
    );
  });

  it('drops a refresh job without a title instead of retrying it', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { refresh, worker } = build();

    await expect(worker.process(job('refresh-title-credits', {}))).resolves.toBeNull();
    expect(refresh.refresh).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'ingestion.title_credits.malformed_job' }),
    );
  });

  it('skips an unknown job without failing it', async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { worker } = build();

    await expect(worker.process(job('something-else', {}))).resolves.toBeNull();
  });
});
