import { DIGEST_THRESHOLDS } from '../../../config/digest.config';

import { measured } from '../domain/entities/measured';
import type { QueueStats, SiteStats, Snapshot } from '../domain/entities/snapshot';
import { ApiKeyState, BackupResult } from '../domain/entities/snapshot';
import { available, unavailable } from '../domain/entities/source-reading';

export const THRESHOLDS = DIGEST_THRESHOLDS;
export const NOW_MS = Date.UTC(2026, 10, 22, 6, 0, 0);

export const healthyQueue = (queue = 'ingestion'): QueueStats => ({
  queue,
  backlogNow: 3,
  backlogMax24h: measured(40, 38),
  completed24h: measured(1200, 1100),
  failed24h: measured(0, 0),
  retried24h: measured(2, 1),
  failedJobs: [],
});

export const healthySite = (): SiteStats => ({
  requests24h: measured(13500, 12800),
  serverErrors24h: measured(0, 0),
  renderP95Seconds: measured(0.17, 0.16),
  peakRssBytes: measured(250 * 1024 * 1024, 240 * 1024 * 1024),
  eventLoopDelayP99Seconds: measured(0.01, 0.01),
  botShare: null,
});

export const greenSnapshot = (): Snapshot => ({
  date: '2026-11-22',
  generatedAtMs: NOW_MS,
  product: available({ newUsers: measured(14, 12), actions: measured(820, 790) }),
  episodes: available({ aligned: 40, incomplete: [] }),
  site: available(healthySite()),
  queues: available([healthyQueue('ingestion'), healthyQueue('stats-queue')]),
  apiKeys: available([
    { provider: 'TMDB', state: ApiKeyState.VALID },
    { provider: 'Trakt', state: ApiKeyState.VALID },
  ]),
  httpErrors: available([]),
  backup: available({
    lastRunAgeHours: 6,
    lastResult: BackupResult.SUCCESS,
    sizeBytes: measured(512 * 1024 * 1024, 500 * 1024 * 1024),
  }),
  infra: available({
    databaseUp: true,
    redisUp: true,
    redisMemoryUsedBytes: 9_500_000,
    redisMemoryMaxBytes: null,
  }),
  scheduler: available([
    {
      jobName: 'sync-trending',
      lastSuccessAgeHours: 5,
      lastFailureAgeHours: null,
      lastPlannedRunAgeHours: 5.1,
      previousPlannedRunAgeHours: 9.1,
    },
  ]),
});

export const redSnapshot = (): Snapshot => ({
  ...greenSnapshot(),
  apiKeys: available([
    { provider: 'TMDB', state: ApiKeyState.INVALID },
    { provider: 'Trakt', state: ApiKeyState.DEGRADED },
  ]),
  queues: available([
    {
      ...healthyQueue('ingestion'),
      failed24h: measured(60, 2),
      completed24h: measured(300, 1100),
      failedJobs: [{ jobName: 'sync-show', count: 55 }],
    },
  ]),
  product: available({ newUsers: measured(0, 14), actions: measured(300, 800) }),
  episodes: available({
    aligned: 12,
    incomplete: [{ title: 'Bolek i Lolek', aired: 23, paired: 7, followers: 2 }],
  }),
});

export const unavailableSnapshot = (): Snapshot => ({
  ...greenSnapshot(),
  queues: unavailable('Grafana недоступна'),
  scheduler: unavailable('метрики планувальника ще немає'),
  product: unavailable('звіти про людей ще не підключені'),
  episodes: unavailable('звіти про людей ще не підключені'),
  site: unavailable('метрик запитів сайту немає'),
});
