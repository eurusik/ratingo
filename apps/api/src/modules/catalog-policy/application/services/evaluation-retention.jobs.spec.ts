import { Logger } from '@nestjs/common';

import { CATALOG_POLICY_JOBS } from '@/modules/catalog-policy/catalog-policy.constants';
import { EVALUATION_RETENTION } from '@/modules/catalog-policy/domain/constants/evaluation-retention.constants';

import { EvaluationRetentionJobs } from './evaluation-retention.jobs';

describe('EvaluationRetentionJobs', () => {
  let queue: { add: jest.Mock };
  let jobs: EvaluationRetentionJobs;

  beforeEach(() => {
    queue = { add: jest.fn().mockResolvedValue(undefined) };
    jobs = new EvaluationRetentionJobs(queue as never);
  });

  afterEach(() => jest.restoreAllMocks());

  it('queues one prune on start that leaves no completed or failed job behind', async () => {
    await jobs.queueOnStart();

    expect(queue.add).toHaveBeenCalledWith(
      CATALOG_POLICY_JOBS.PRUNE_EVALUATIONS,
      {},
      expect.objectContaining({
        jobId: 'prune-evaluations_on-start',
        removeOnComplete: true,
        removeOnFail: true,
      }),
    );
  });

  it('queues a prune for when the grace period of a promotion is over', async () => {
    await jobs.queueAfterPromotion('run-1');

    expect(queue.add).toHaveBeenCalledWith(
      CATALOG_POLICY_JOBS.PRUNE_EVALUATIONS,
      {},
      expect.objectContaining({
        jobId: 'prune-evaluations_after-promotion_run-1',
        delay: EVALUATION_RETENTION.AFTER_PROMOTION_DELAY_MS,
      }),
    );
    expect(EVALUATION_RETENTION.AFTER_PROMOTION_DELAY_MS).toBeGreaterThan(
      EVALUATION_RETENTION.PROMOTION_GRACE_DAYS * 86_400_000,
    );
  });

  it('logs and swallows a queue failure so the caller is not failed by it', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    queue.add.mockRejectedValueOnce(new Error('redis down'));

    await expect(jobs.queueAfterPromotion('run-1')).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'catalog_policy.evaluations_prune.enqueue_failed' }),
    );
  });
});
