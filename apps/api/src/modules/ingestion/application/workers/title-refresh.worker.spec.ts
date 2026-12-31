import { Logger } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';

import { TitleRefreshWorker } from './title-refresh.worker';

const job = (name: string, data: object) => ({ id: 'refresh_show_7_1', name, data }) as never;

describe('TitleRefreshWorker', () => {
  const pipeline = { refresh: jest.fn() };
  const worker = new TitleRefreshWorker(pipeline as never);
  let error: jest.SpyInstance;

  beforeEach(() => {
    pipeline.refresh.mockReset().mockResolvedValue({ outcome: 'updated' });
    error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('keeps the outcome on the job for the one who waits', async () => {
    const data = { type: MediaType.SHOW, tmdbId: 7 };

    await expect(worker.process(job('refresh-title', data))).resolves.toEqual({
      outcome: 'updated',
    });
    expect(pipeline.refresh).toHaveBeenCalledWith(data, 'refresh_show_7_1');
  });

  it('fails the job and logs why when a source does not answer', async () => {
    pipeline.refresh.mockRejectedValue(new Error('TMDB 503'));

    await expect(
      worker.process(job('refresh-title', { type: MediaType.MOVIE, tmdbId: 7 })),
    ).rejects.toThrow('TMDB 503');
    expect(error).toHaveBeenCalledWith({
      message: 'ingestion.title_refresh.failed',
      jobId: 'refresh_show_7_1',
      reason: 'TMDB 503',
    });
  });

  it.each([
    ['another-job', { type: MediaType.MOVIE, tmdbId: 7 }],
    ['refresh-title', { type: 'person', tmdbId: 7 }],
    ['refresh-title', { type: MediaType.MOVIE }],
  ])('fails %s with %j instead of calling it done', async (name, data) => {
    await expect(worker.process(job(name, data))).rejects.toThrow();
    expect(pipeline.refresh).not.toHaveBeenCalled();
  });
});
