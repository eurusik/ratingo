import { Logger } from '@nestjs/common';

import { TitleCreditsBackfillStarter } from './title-credits-backfill.starter';

describe('TitleCreditsBackfillStarter', () => {
  afterEach(() => jest.restoreAllMocks());

  it('schedules the one-time credits backfill when the worker starts', async () => {
    const jobs = { scheduleBackfill: jest.fn().mockResolvedValue(undefined) };

    await new TitleCreditsBackfillStarter(jobs as never).onApplicationBootstrap();

    expect(jobs.scheduleBackfill).toHaveBeenCalledTimes(1);
  });

  it('does not stop the worker from starting when Redis refuses the job', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const jobs = { scheduleBackfill: jest.fn().mockRejectedValue(new Error('redis down')) };

    await expect(
      new TitleCreditsBackfillStarter(jobs as never).onApplicationBootstrap(),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'ingestion.title_credits_backfill.schedule_failed',
        reason: 'redis down',
      }),
    );
  });
});
