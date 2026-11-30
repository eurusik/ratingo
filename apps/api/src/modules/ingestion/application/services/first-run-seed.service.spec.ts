import { Logger } from '@nestjs/common';

import { type ScheduledJobConfig } from '@/config/scheduler.config';
import {
  FIRST_RUN_FLAGS_DELAY_MS,
  FIRST_RUN_TRENDING_PAGES,
} from '@/modules/ingestion/ingestion.constants';

import { FirstRunSeedService } from './first-run-seed.service';

const job = (name: string, jobType: string, data: Record<string, unknown> = {}) =>
  ({
    name,
    jobType,
    data,
    enabled: true,
    pattern: '0 0 * * *',
    jobId: `scheduled-${name}`,
    description: name,
  }) satisfies ScheduledJobConfig;

const SCHEDULED_JOBS: ScheduledJobConfig[] = [
  job('trackedShows', 'sync-tracked-shows'),
  job('trending', 'sync-trending-dispatcher', { pages: 10, syncStats: true }),
  job('nowPlaying', 'sync-now-playing', { region: 'UA' }),
  job('nowPlayingFlags', 'update-now-playing-flags', { region: 'UA' }),
  job('newReleases', 'sync-new-releases', { region: 'US', daysBack: 30 }),
  job('upcomingMovies', 'sync-upcoming-movies'),
];

const setup = ({
  schedulerEnabled = true,
  hasMedia = false,
  hasPolicy = true,
  jobs = SCHEDULED_JOBS,
} = {}) => {
  const queue = { addBulk: jest.fn().mockResolvedValue([]) };
  const service = new FirstRunSeedService(
    queue as never,
    { enabled: schedulerEnabled, timezone: 'UTC', envPrefix: 'test', jobs } as never,
    { hasAnyMedia: jest.fn().mockResolvedValue(hasMedia) } as never,
    { hasActivePolicy: jest.fn().mockResolvedValue(hasPolicy) } as never,
  );
  return { queue, service };
};

describe('FirstRunSeedService', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('queues the first fill on an empty catalog with an active policy', async () => {
    const { queue, service } = setup();

    await service.onApplicationBootstrap();

    expect(queue.addBulk).toHaveBeenCalledWith([
      {
        name: 'sync-trending-dispatcher',
        data: { pages: FIRST_RUN_TRENDING_PAGES, syncStats: false },
        opts: { jobId: 'first-run-trending', delay: undefined },
      },
      {
        name: 'sync-now-playing',
        data: { region: 'UA' },
        opts: { jobId: 'first-run-nowPlaying', delay: undefined },
      },
      {
        name: 'sync-new-releases',
        data: { region: 'US', daysBack: 30 },
        opts: { jobId: 'first-run-newReleases', delay: undefined },
      },
      {
        name: 'sync-upcoming-movies',
        data: {},
        opts: { jobId: 'first-run-upcomingMovies', delay: undefined },
      },
      {
        name: 'update-now-playing-flags',
        data: { region: 'UA' },
        opts: { jobId: 'first-run-nowPlayingFlags', delay: FIRST_RUN_FLAGS_DELAY_MS },
      },
    ]);
  });

  it.each([
    ['the scheduler is off', { schedulerEnabled: false }],
    ['the catalog already has titles', { hasMedia: true }],
    ['there is no active policy', { hasPolicy: false }],
  ])('queues nothing when %s', async (_case, options) => {
    const { queue, service } = setup(options);

    await service.onApplicationBootstrap();

    expect(queue.addBulk).not.toHaveBeenCalled();
  });

  it('warns with a reason when there is no active policy', async () => {
    const { service } = setup({ hasPolicy: false });

    await service.onApplicationBootstrap();

    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'catalog.first_run.skipped' }),
    );
  });

  it('skips a job that is turned off in the scheduler', async () => {
    const jobs = SCHEDULED_JOBS.map((scheduled) =>
      scheduled.name === 'upcomingMovies' ? { ...scheduled, enabled: false } : scheduled,
    );
    const { queue, service } = setup({ jobs });

    await service.onApplicationBootstrap();

    const names = (queue.addBulk.mock.calls[0][0] as Array<{ name: string }>).map((j) => j.name);
    expect(names).not.toContain('sync-upcoming-movies');
  });

  it('logs an error instead of crashing the worker when queueing fails', async () => {
    const { queue, service } = setup();
    queue.addBulk.mockRejectedValue(new Error('redis down'));

    await expect(service.onApplicationBootstrap()).resolves.toBeUndefined();
    expect(Logger.prototype.error).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'catalog.first_run.failed' }),
    );
  });
});
