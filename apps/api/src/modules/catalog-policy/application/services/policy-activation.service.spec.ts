/**
 * Policy Activation Service Tests
 */

import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';

import { PolicyActivationService } from './policy-activation.service';
import { RunAggregationService } from './run-aggregation.service';
import { CatalogPolicyService } from './catalog-policy.service';
import { EvaluationRetentionJobs } from './evaluation-retention.jobs';
import {
  CATALOG_POLICY_REPOSITORY,
  CATALOG_EVALUATION_RUN_REPOSITORY,
  POLICY_ACTIVATION_REPOSITORY,
} from '@/modules/catalog-policy/domain/repositories';
import {
  CATALOG_POLICY_QUEUE,
  CATALOG_POLICY_JOBS,
} from '@/modules/catalog-policy/catalog-policy.constants';
import {
  ACTIVE_EVALUATION_CONTEXTS,
  FAN_OUT_EVALUATION_CONTEXTS,
} from '@/modules/catalog-policy/domain/constants/evaluation.constants';
import {
  PolicyNotFoundError,
  RunNotFoundError,
  PolicyAlreadyActiveError,
  RunAlreadyInProgressError,
} from '@/modules/catalog-policy/domain/errors';

describe('PolicyActivationService', () => {
  let service: PolicyActivationService;
  let mockPolicyRepository: any;
  let mockRunRepository: any;
  let mockPolicyActivationRepository: any;
  let mockQueue: any;
  let mockAggregationService: any;
  let mockCatalogPolicyService: any;
  let mockRetentionJobs: { queueAfterPromotion: jest.Mock };

  beforeEach(async () => {
    mockPolicyRepository = {
      findById: jest.fn(),
      findActive: jest.fn(),
      activate: jest.fn(),
    };

    mockRunRepository = {
      create: jest.fn(),
      findById: jest.fn(),
      findByPolicyId: jest.fn(),
      findAll: jest.fn(),
      update: jest.fn(),
      incrementCounters: jest.fn(),
      recordError: jest.fn(),
      transitionToCancelled: jest.fn(),
    };

    mockPolicyActivationRepository = {
      createRunWithSnapshot: jest.fn().mockResolvedValue({
        runId: 'run-123',
        baselinePolicyVersion: 1,
        totalReadySnapshot: 1000,
        snapshotCutoff: new Date(),
      }),
      promoteRun: jest.fn(),
      countReadyMediaItems: jest.fn().mockResolvedValue(1000),
    };

    mockQueue = {
      add: jest.fn(),
    };

    mockAggregationService = {
      aggregateCounters: jest.fn().mockResolvedValue({
        processed: 0,
        eligible: 0,
        ineligible: 0,
        errors: 0,
      }),
    };

    mockRetentionJobs = { queueAfterPromotion: jest.fn().mockResolvedValue(undefined) };

    mockCatalogPolicyService = {
      listAll: jest.fn().mockResolvedValue([]),
      getById: jest.fn(),
      getActive: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PolicyActivationService,
        { provide: CATALOG_POLICY_REPOSITORY, useValue: mockPolicyRepository },
        { provide: CATALOG_EVALUATION_RUN_REPOSITORY, useValue: mockRunRepository },
        { provide: POLICY_ACTIVATION_REPOSITORY, useValue: mockPolicyActivationRepository },
        { provide: getQueueToken(CATALOG_POLICY_QUEUE), useValue: mockQueue },
        { provide: RunAggregationService, useValue: mockAggregationService },
        { provide: CatalogPolicyService, useValue: mockCatalogPolicyService },
        { provide: EvaluationRetentionJobs, useValue: mockRetentionJobs },
      ],
    }).compile();

    service = module.get<PolicyActivationService>(PolicyActivationService);
  });

  describe('preparePolicy', () => {
    it('should throw PolicyNotFoundError when policy does not exist', async () => {
      mockPolicyRepository.findById.mockResolvedValue(null);

      await expect(service.preparePolicy('non-existent-id')).rejects.toThrow(PolicyNotFoundError);
    });

    it('should throw PolicyAlreadyActiveError when policy is already active', async () => {
      mockPolicyRepository.findById.mockResolvedValue({
        id: 'policy-1',
        version: 2,
        isActive: true,
      });

      await expect(service.preparePolicy('policy-1')).rejects.toThrow(PolicyAlreadyActiveError);
    });

    it('should throw RunAlreadyInProgressError when a run is already in progress', async () => {
      mockPolicyRepository.findById.mockResolvedValue({
        id: 'policy-1',
        version: 2,
        isActive: false,
      });
      mockRunRepository.findByPolicyId.mockResolvedValue([{ id: 'run-1', status: 'running' }]);

      await expect(service.preparePolicy('policy-1')).rejects.toThrow(RunAlreadyInProgressError);
    });

    it('should create run and queue job when policy is valid', async () => {
      mockPolicyRepository.findById.mockResolvedValue({
        id: 'policy-1',
        version: 2,
        isActive: false,
      });
      mockRunRepository.findByPolicyId.mockResolvedValue([]);

      const result = await service.preparePolicy('policy-1');

      expect(result.runId).toBe('run-123');
      expect(result.status).toBe('running');
      expect(mockPolicyActivationRepository.createRunWithSnapshot).toHaveBeenCalledWith({
        targetPolicyId: 'policy-1',
        targetPolicyVersion: 2,
      });
      expect(mockQueue.add).toHaveBeenCalledTimes(3);
      expect(mockQueue.add).toHaveBeenCalledWith(
        're-evaluate-all',
        expect.objectContaining({
          runId: 'run-123',
          policyVersion: 2,
          context: 'catalog',
        }),
        expect.any(Object),
      );
      expect(mockQueue.add).toHaveBeenCalledWith(
        're-evaluate-all',
        expect.objectContaining({
          runId: 'run-123',
          policyVersion: 2,
          context: 'trending',
        }),
        expect.any(Object),
      );
      expect(mockQueue.add).toHaveBeenCalledWith(
        're-evaluate-all',
        expect.objectContaining({
          runId: 'run-123',
          policyVersion: 2,
          context: 'upcoming',
        }),
        expect.any(Object),
      );
    });
  });

  describe('getRunStatus', () => {
    it('should throw RunNotFoundError when run does not exist', async () => {
      mockRunRepository.findById.mockResolvedValue(null);

      await expect(service.getRunStatus('non-existent-run')).rejects.toThrow(RunNotFoundError);
    });

    it('should calculate coverage correctly', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        targetPolicyId: 'policy-1',
        targetPolicyVersion: 2,
        status: 'running',
        totalReadySnapshot: 1000,
        processed: 500,
        eligible: 400,
        ineligible: 80,
        errors: 0,
        startedAt: new Date(),
        finishedAt: null,
        promotedAt: null,
        promotedBy: null,
      });

      // Mock live counters for running status
      mockAggregationService.aggregateCounters.mockResolvedValue({
        processed: 500,
        eligible: 400,
        ineligible: 80,
        errors: 0,
      });

      const result = await service.getRunStatus('run-1');

      expect(result.coverage).toBe(0.5);
      expect(result.processed).toBe(500);
      // Item-level progress: an item only counts once ALL active contexts are evaluated
      expect(mockAggregationService.aggregateCounters).toHaveBeenCalledWith(
        'run-1',
        ACTIVE_EVALUATION_CONTEXTS,
      );
    });

    it('should return coverage 0 when totalReadySnapshot is 0', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        targetPolicyId: 'policy-1',
        targetPolicyVersion: 2,
        status: 'prepared',
        totalReadySnapshot: 0,
        processed: 0,
        eligible: 0,
        ineligible: 0,
        errors: 0,
        startedAt: new Date(),
        finishedAt: new Date(),
        promotedAt: null,
        promotedBy: null,
      });

      const result = await service.getRunStatus('run-1');

      expect(result.coverage).toBe(0);
    });
  });

  describe('readyToPromote flag', () => {
    it('should be true only when status=prepared, coverage=100%, errors=0', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        targetPolicyId: 'policy-1',
        targetPolicyVersion: 2,
        status: 'prepared',
        totalReadySnapshot: 1000,
        processed: 1000,
        eligible: 900,
        ineligible: 100,
        errors: 0,
        startedAt: new Date(),
        finishedAt: new Date(),
        promotedAt: null,
        promotedBy: null,
      });

      const result = await service.getRunStatus('run-1');

      expect(result.readyToPromote).toBe(true);
      expect(result.blockingReasons).toEqual([]);
    });

    it('should be false when status is not prepared', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        targetPolicyId: 'policy-1',
        targetPolicyVersion: 2,
        status: 'running',
        totalReadySnapshot: 1000,
        processed: 1000,
        eligible: 900,
        ineligible: 100,
        errors: 0,
        startedAt: new Date(),
        finishedAt: null,
        promotedAt: null,
        promotedBy: null,
      });

      // Mock live counters for running status
      mockAggregationService.aggregateCounters.mockResolvedValue({
        processed: 1000,
        eligible: 900,
        ineligible: 100,
        errors: 0,
      });

      const result = await service.getRunStatus('run-1');

      expect(result.readyToPromote).toBe(false);
      expect(result.blockingReasons).toContain('RUN_NOT_SUCCESS');
    });

    it('should be false when coverage < 100%', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        targetPolicyId: 'policy-1',
        targetPolicyVersion: 2,
        status: 'prepared',
        totalReadySnapshot: 1000,
        processed: 999,
        eligible: 899,
        ineligible: 100,
        errors: 0,
        startedAt: new Date(),
        finishedAt: new Date(),
        promotedAt: null,
        promotedBy: null,
      });

      const result = await service.getRunStatus('run-1');

      expect(result.readyToPromote).toBe(false);
      expect(result.blockingReasons).toContain('COVERAGE_NOT_MET');
    });

    it('should be false when errors > 0', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        targetPolicyId: 'policy-1',
        targetPolicyVersion: 2,
        status: 'prepared',
        totalReadySnapshot: 1000,
        processed: 1000,
        eligible: 899,
        ineligible: 100,
        errors: 1,
        startedAt: new Date(),
        finishedAt: new Date(),
        promotedAt: null,
        promotedBy: null,
      });

      const result = await service.getRunStatus('run-1');

      expect(result.readyToPromote).toBe(false);
      expect(result.blockingReasons).toContain('ERRORS_EXCEEDED');
    });

    it('should be false when already promoted', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        targetPolicyId: 'policy-1',
        targetPolicyVersion: 2,
        status: 'promoted',
        totalReadySnapshot: 1000,
        processed: 1000,
        eligible: 900,
        ineligible: 100,
        errors: 0,
        startedAt: new Date(),
        finishedAt: new Date(),
        promotedAt: new Date(),
        promotedBy: 'admin',
      });

      const result = await service.getRunStatus('run-1');

      expect(result.readyToPromote).toBe(false);
      expect(result.blockingReasons).toContain('ALREADY_PROMOTED');
    });

    it('should accumulate multiple blocking reasons', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        targetPolicyId: 'policy-1',
        targetPolicyVersion: 2,
        status: 'running',
        totalReadySnapshot: 1000,
        processed: 500,
        eligible: 400,
        ineligible: 95,
        errors: 5,
        startedAt: new Date(),
        finishedAt: null,
        promotedAt: null,
        promotedBy: null,
      });

      // Mock live counters for running status
      mockAggregationService.aggregateCounters.mockResolvedValue({
        processed: 500,
        eligible: 400,
        ineligible: 95,
        errors: 5,
      });

      const result = await service.getRunStatus('run-1');

      expect(result.readyToPromote).toBe(false);
      expect(result.blockingReasons).toContain('RUN_NOT_SUCCESS');
      expect(result.blockingReasons).toContain('COVERAGE_NOT_MET');
      expect(result.blockingReasons).toContain('ERRORS_EXCEEDED');
    });
  });

  describe('promoteRun', () => {
    it('should fail when run not found', async () => {
      mockRunRepository.findById.mockResolvedValue(null);

      const result = await service.promoteRun('non-existent');

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should fail when status is not prepared', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        status: 'running',
        totalReadySnapshot: 1000,
        processed: 1000,
        errors: 0,
        promotedAt: null,
        targetPolicyId: 'policy-1',
      });

      const result = await service.promoteRun('run-1');

      expect(result.success).toBe(false);
      expect(result.error).toContain('status is running');
    });

    it('should fail when coverage below threshold', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        status: 'prepared',
        totalReadySnapshot: 1000,
        processed: 900,
        errors: 0,
        promotedAt: null,
        targetPolicyId: 'policy-1',
      });

      const result = await service.promoteRun('run-1');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Coverage');
    });

    it('should fail when errors exceed threshold', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        status: 'prepared',
        totalReadySnapshot: 1000,
        processed: 1000,
        errors: 5,
        promotedAt: null,
        targetPolicyId: 'policy-1',
      });

      const result = await service.promoteRun('run-1');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Errors');
    });

    it('should fail when already promoted', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        status: 'prepared',
        totalReadySnapshot: 1000,
        processed: 1000,
        errors: 0,
        promotedAt: new Date(),
        targetPolicyId: 'policy-1',
      });

      const result = await service.promoteRun('run-1');

      expect(result.success).toBe(false);
      expect(result.error).toContain('already promoted');
    });

    it('should succeed and activate policy when all conditions met', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        status: 'prepared',
        totalReadySnapshot: 1000,
        processed: 1000,
        errors: 0,
        promotedAt: null,
        targetPolicyId: 'policy-1',
        targetPolicyVersion: 2,
      });

      const result = await service.promoteRun('run-1');

      expect(result.success).toBe(true);
      expect(mockPolicyActivationRepository.promoteRun).toHaveBeenCalledWith({
        runId: 'run-1',
        targetPolicyId: 'policy-1',
        newStatus: 'promoted',
        promotedBy: 'system',
      });
      expect(mockRetentionJobs.queueAfterPromotion).toHaveBeenCalledWith('run-1');
    });

    it('should queue post-snapshot evaluations for every active context after promotion', async () => {
      const snapshotCutoff = new Date('2024-01-01T00:00:00Z');
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        status: 'prepared',
        totalReadySnapshot: 1000,
        processed: 1000,
        errors: 0,
        promotedAt: null,
        targetPolicyId: 'policy-1',
        targetPolicyVersion: 2,
        snapshotCutoff,
      });

      const result = await service.promoteRun('run-1');

      expect(result.success).toBe(true);
      expect(mockQueue.add).toHaveBeenCalledTimes(FAN_OUT_EVALUATION_CONTEXTS.length);
      for (const context of FAN_OUT_EVALUATION_CONTEXTS) {
        expect(mockQueue.add).toHaveBeenCalledWith(
          CATALOG_POLICY_JOBS.RE_EVALUATE_ALL,
          expect.objectContaining({
            runId: 'run-1',
            policyVersion: 2,
            context,
            afterSnapshot: true,
          }),
          expect.objectContaining({ jobId: `reeval-post_2_run-1_${context}` }),
        );
      }
    });

    it('should not queue post-snapshot evaluations when promotion fails', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        status: 'prepared',
        totalReadySnapshot: 1000,
        processed: 1000,
        errors: 0,
        promotedAt: null,
        targetPolicyId: 'policy-1',
        targetPolicyVersion: 2,
        snapshotCutoff: new Date(),
      });
      mockPolicyActivationRepository.promoteRun.mockRejectedValue(new Error('boom'));

      const result = await service.promoteRun('run-1');

      expect(result.success).toBe(false);
      expect(mockQueue.add).not.toHaveBeenCalled();
    });

    it('should still report success when queueing post-snapshot evaluations fails', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        status: 'prepared',
        totalReadySnapshot: 1000,
        processed: 1000,
        errors: 0,
        promotedAt: null,
        targetPolicyId: 'policy-1',
        targetPolicyVersion: 2,
        snapshotCutoff: new Date(),
      });
      mockQueue.add.mockRejectedValue(new Error('redis down'));

      const result = await service.promoteRun('run-1');

      expect(result.success).toBe(true);
    });

    it('should allow custom coverage threshold', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        status: 'prepared',
        totalReadySnapshot: 1000,
        processed: 950,
        errors: 0,
        promotedAt: null,
        targetPolicyId: 'policy-1',
        targetPolicyVersion: 2,
      });

      const result = await service.promoteRun('run-1', { coverageThreshold: 0.95 });

      expect(result.success).toBe(true);
      expect(mockPolicyActivationRepository.promoteRun).toHaveBeenCalled();
    });

    it('should allow custom error threshold', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        status: 'prepared',
        totalReadySnapshot: 1000,
        processed: 1000,
        errors: 5,
        promotedAt: null,
        targetPolicyId: 'policy-1',
        targetPolicyVersion: 2,
      });

      const result = await service.promoteRun('run-1', { maxErrors: 10 });

      expect(result.success).toBe(true);
      expect(mockPolicyActivationRepository.promoteRun).toHaveBeenCalled();
    });
  });

  describe('cancelRun', () => {
    it('should fail when run not found', async () => {
      mockRunRepository.findById.mockResolvedValue(null);

      const result = await service.cancelRun('non-existent');

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should fail when run is in terminal state', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        status: 'promoted',
      });

      const result = await service.cancelRun('run-1');

      expect(result.success).toBe(false);
      expect(result.error).toContain('can only cancel');
    });

    it('should succeed when run is running', async () => {
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        status: 'running',
      });
      mockRunRepository.transitionToCancelled.mockResolvedValue(true);

      const result = await service.cancelRun('run-1');

      expect(result.success).toBe(true);
      expect(mockRunRepository.transitionToCancelled).toHaveBeenCalledWith('run-1', [
        'running',
        'prepared',
      ]);
      expect(mockRunRepository.update).not.toHaveBeenCalled();
    });

    it('should report a conflict when the run changed status after it was read', async () => {
      // Read says PREPARED, but a concurrent promote won the race: guarded update hits 0 rows
      mockRunRepository.findById.mockResolvedValue({
        id: 'run-1',
        status: 'prepared',
      });
      mockRunRepository.transitionToCancelled.mockResolvedValue(false);

      const result = await service.cancelRun('run-1');

      expect(result.success).toBe(false);
      expect(result.error).toContain('changed concurrently');
      expect(mockRunRepository.update).not.toHaveBeenCalled();
    });
  });
});
