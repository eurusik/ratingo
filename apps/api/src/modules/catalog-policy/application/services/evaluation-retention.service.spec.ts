import { Logger } from '@nestjs/common';

import { EVALUATION_RETENTION } from '@/modules/catalog-policy/domain/constants/evaluation-retention.constants';
import { RunStatus } from '@/modules/catalog-policy/domain/constants/evaluation.constants';
import { type CatalogEvaluationRun } from '@/modules/catalog-policy/domain/repositories';

import { EvaluationRetentionService } from './evaluation-retention.service';

const NOW = new Date('2026-12-17T12:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

const run = (overrides: Partial<CatalogEvaluationRun>): CatalogEvaluationRun =>
  ({
    id: 'run',
    policyVersion: 0,
    status: RunStatus.PROMOTED,
    targetPolicyVersion: null,
    baselinePolicyVersion: null,
    startedAt: daysAgo(30),
    promotedAt: null,
    ...overrides,
  }) as CatalogEvaluationRun;

describe('EvaluationRetentionService', () => {
  const promotion = run({
    id: 'promote-12',
    targetPolicyVersion: 12,
    baselinePolicyVersion: 11,
    startedAt: daysAgo(21),
    promotedAt: daysAgo(20),
  });
  const stale = run({
    id: 'stale',
    status: RunStatus.PREPARED,
    targetPolicyVersion: 6,
    baselinePolicyVersion: 2,
    startedAt: daysAgo(60),
  });

  let runsByStatus: Record<string, CatalogEvaluationRun[]>;
  let policies: { findActive: jest.Mock };
  let runs: { findByStatuses: jest.Mock; cancelSuperseded: jest.Mock };
  let evaluations: { listPolicyVersions: jest.Mock; deleteVersionBatch: jest.Mock };
  let metrics: { recordPruned: jest.Mock; recordSupersededRuns: jest.Mock };
  let service: EvaluationRetentionService;

  beforeEach(() => {
    runsByStatus = { [RunStatus.PROMOTED]: [promotion], [RunStatus.PREPARED]: [stale] };
    policies = { findActive: jest.fn().mockResolvedValue({ version: 12 }) };
    runs = {
      findByStatuses: jest.fn((statuses: string[]) =>
        Promise.resolve(statuses.flatMap((status) => runsByStatus[status] ?? [])),
      ),
      cancelSuperseded: jest.fn((runId: string) => {
        runsByStatus[RunStatus.PREPARED] = runsByStatus[RunStatus.PREPARED].filter(
          (candidate) => candidate.id !== runId,
        );
        return Promise.resolve(true);
      }),
    };
    evaluations = {
      listPolicyVersions: jest.fn().mockResolvedValue([0, 2, 6, 11, 12]),
      deleteVersionBatch: jest.fn().mockResolvedValue(0),
    };
    metrics = { recordPruned: jest.fn(), recordSupersededRuns: jest.fn() };
    service = new EvaluationRetentionService(
      policies as never,
      runs as never,
      evaluations as never,
      metrics,
      { now: () => NOW },
    );
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  it('cancels stale prepared runs with a reason before deleting their versions', async () => {
    await service.prune();

    expect(runs.cancelSuperseded).toHaveBeenCalledWith('stale', {
      type: 'CANCELLED_SUPERSEDED_BY_ACTIVE_POLICY',
      activePolicyVersion: 12,
      timestamp: NOW.toISOString(),
    });
    expect(new Set(evaluations.deleteVersionBatch.mock.calls.map(([version]) => version))).toEqual(
      new Set([2, 6, 11]),
    );
    expect(metrics.recordSupersededRuns).toHaveBeenCalledWith(1);
  });

  it('deletes a version in batches until a batch deletes nothing', async () => {
    evaluations.listPolicyVersions.mockResolvedValue([0, 11, 12]);
    evaluations.deleteVersionBatch
      .mockResolvedValueOnce(EVALUATION_RETENTION.DELETE_BATCH_SIZE)
      .mockResolvedValueOnce(EVALUATION_RETENTION.DELETE_BATCH_SIZE)
      .mockResolvedValueOnce(12)
      .mockResolvedValueOnce(0);

    await service.prune();

    expect(evaluations.deleteVersionBatch).toHaveBeenCalledTimes(4);
    expect(metrics.recordPruned.mock.calls.flat()).toEqual([
      EVALUATION_RETENTION.DELETE_BATCH_SIZE,
      EVALUATION_RETENTION.DELETE_BATCH_SIZE,
      12,
    ]);
  });

  it('stops deleting a version once a run starts using it', async () => {
    evaluations.listPolicyVersions.mockResolvedValue([0, 11, 12]);
    evaluations.deleteVersionBatch.mockImplementationOnce(() => {
      runsByStatus[RunStatus.RUNNING] = [
        run({
          id: 'rollback',
          status: RunStatus.RUNNING,
          targetPolicyVersion: 11,
          baselinePolicyVersion: 12,
        }),
      ];
      return Promise.resolve(EVALUATION_RETENTION.DELETE_BATCH_SIZE);
    });

    await service.prune();

    expect(evaluations.deleteVersionBatch).toHaveBeenCalledTimes(1);
    expect(evaluations.deleteVersionBatch).toHaveBeenCalledWith(
      11,
      EVALUATION_RETENTION.DELETE_BATCH_SIZE,
    );
  });

  it('never deletes the placeholder or the active version', async () => {
    await service.prune();

    const deleted = evaluations.deleteVersionBatch.mock.calls.map(([version]) => version);
    expect(deleted).not.toContain(0);
    expect(deleted).not.toContain(12);
  });

  it('does not count a run that changed status before it could be cancelled', async () => {
    runs.cancelSuperseded.mockResolvedValueOnce(false);

    await service.prune();

    expect(metrics.recordSupersededRuns).not.toHaveBeenCalled();
  });

  it('logs what it deleted before rethrowing a failure', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    evaluations.deleteVersionBatch.mockRejectedValueOnce(new Error('db down'));

    await expect(service.prune()).rejects.toThrow('db down');
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'catalog_policy.evaluations_prune.failed', deleted: 0 }),
    );
  });

  it('deletes nothing without an active policy', async () => {
    policies.findActive.mockResolvedValue(null);

    await service.prune();

    expect(runs.cancelSuperseded).not.toHaveBeenCalled();
    expect(evaluations.deleteVersionBatch).not.toHaveBeenCalled();
  });
});
