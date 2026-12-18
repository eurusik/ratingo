/**
 * Catalog Policy E2E Test Harness
 *
 * Provides in-memory implementations of repositories and queue
 * for testing the policy activation flow without real database/Redis.
 */

import { INestApplication, ValidationPipe, CanActivate, ExecutionContext } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import * as request from 'supertest';

import { ResponseInterceptor } from '../../src/common/interceptors/response.interceptor';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { PolicyActivationExceptionFilter } from '../../src/modules/catalog-policy/presentation/filters/policy-activation-exception.filter';
import { DryRunExceptionFilter } from '../../src/modules/catalog-policy/presentation/filters/dry-run-exception.filter';

import {
  PolicyController,
  RunController,
  DryRunController,
} from '../../src/modules/catalog-policy/presentation/controllers';
import { EvaluationRetentionJobs } from '../../src/modules/catalog-policy/application/services/evaluation-retention.jobs';
import { EvaluationRetentionService } from '../../src/modules/catalog-policy/application/services/evaluation-retention.service';
import { PolicyActivationService } from '../../src/modules/catalog-policy/application/services/policy-activation.service';
import { EVALUATION_RETENTION_METRICS_PORT } from '../../src/modules/catalog-policy/domain/ports/evaluation-retention-metrics.port';
import { CLOCK_PORT } from '../../src/modules/shared/clock';
import { DiffService } from '../../src/modules/catalog-policy/application/services/diff.service';
import { DryRunService } from '../../src/modules/catalog-policy/application/services/dry-run.service';
import dryRunConfig from '../../src/config/dry-run.config';
import { CatalogPolicyService } from '../../src/modules/catalog-policy/application/services/catalog-policy.service';
import { RunAggregationService } from '../../src/modules/catalog-policy/application/services/run-aggregation.service';
import { AdminJwtGuard } from '../../src/modules/auth/presentation/guards/admin-jwt.guard';
import { CATALOG_POLICY_QUEUE } from '../../src/modules/catalog-policy/catalog-policy.constants';
import {
  CATALOG_POLICY_REPOSITORY,
  type ICatalogPolicyRepository,
  CATALOG_EVALUATION_RUN_REPOSITORY,
  type ICatalogEvaluationRunRepository,
  type CatalogEvaluationRun,
  type CreateRunInput,
  type UpdateRunInput,
  type IncrementCountersInput,
  POLICY_ACTIVATION_REPOSITORY,
  type IPolicyActivationRepository,
  type CreateRunWithSnapshotInput,
  type CreateRunWithSnapshotResult,
  type PromoteRunInput,
  DIFF_REPOSITORY,
  type IDiffRepository,
} from '../../src/modules/catalog-policy/domain/repositories';
import type {
  DiffCounts,
  DiffSample,
  ReasonBreakdown,
} from '../../src/modules/catalog-policy/domain/types/diff.types';
import {
  IMediaCatalogEvaluationRepository,
  MEDIA_CATALOG_EVALUATION_REPOSITORY,
} from '../../src/modules/catalog-policy/infrastructure/repositories/media-catalog-evaluation.repository';
import {
  MEDIA_WATCH_OFFERS_REPOSITORY,
  type IMediaWatchOffersRepository,
} from '../../src/modules/provider/public';
import { DRY_RUN_REPOSITORY } from '../../src/modules/catalog-policy/domain/repositories';
import type {
  IDryRunRepository,
  CurrentEvaluation,
} from '../../src/modules/catalog-policy/domain/repositories/dry-run.repository.interface';
import {
  type MediaItemRow,
  mapRowsToPolicyEngineInputs,
} from '../../src/modules/catalog-policy/infrastructure/mappers/policy-input.mapper';
import { MediaType } from '../../src/common/enums/media-type.enum';
import {
  CatalogPolicy,
  PolicyConfig,
  MediaCatalogEvaluation,
  PolicyEngineInput,
} from '../../src/modules/catalog-policy/domain/types/policy.types';
import {
  RunStatus,
  RunStatusType,
  EligibilityStatusType,
} from '../../src/modules/catalog-policy/domain/constants/evaluation.constants';
import type {
  AggregatedCounters,
  RunAnomaly,
  RunCancellation,
  RunProgressCounters,
} from '../../src/modules/catalog-policy/domain/types';

// ============================================================================
// Test Helpers
// ============================================================================

/**
 * Creates a minimal valid PolicyConfig for testing
 */
export function createTestPolicy(overrides: Partial<PolicyConfig> = {}): PolicyConfig {
  return {
    allowedCountries: ['UA'],
    blockedCountries: [],
    blockedCountryMode: 'ANY',
    allowedLanguages: ['uk'],
    blockedLanguages: [],
    globalProviders: [],
    breakoutRules: [],
    eligibilityMode: 'STRICT',
    homepage: { minRelevanceScore: 0 },
    ...overrides,
  };
}

// ============================================================================
// In-Memory Policy Repository
// ============================================================================

class InMemoryPolicyRepository implements ICatalogPolicyRepository {
  private policies: CatalogPolicy[] = [];

  async findActive(): Promise<CatalogPolicy | null> {
    return this.policies.find((p) => p.isActive) ?? null;
  }

  async findById(id: string): Promise<CatalogPolicy | null> {
    return this.policies.find((p) => p.id === id) ?? null;
  }

  async findByVersion(version: number): Promise<CatalogPolicy | null> {
    return this.policies.find((p) => p.version === version) ?? null;
  }

  async create(policy: PolicyConfig): Promise<CatalogPolicy> {
    const maxVersion = Math.max(0, ...this.policies.map((p) => p.version));
    const newPolicy: CatalogPolicy = {
      id: `policy-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      version: maxVersion + 1,
      isActive: false,
      policy,
      createdAt: new Date(),
      activatedAt: null,
    };
    this.policies.push(newPolicy);
    return newPolicy;
  }

  async activate(id: string): Promise<void> {
    this.policies.forEach((p) => {
      p.isActive = p.id === id;
      if (p.id === id) p.activatedAt = new Date();
    });
  }

  async findAll(): Promise<CatalogPolicy[]> {
    return [...this.policies].sort((a, b) => b.version - a.version);
  }

  // Test helper
  clear(): void {
    this.policies = [];
  }
}

// ============================================================================
// In-Memory Run Repository
// ============================================================================

type ErrorSampleEntry = CatalogEvaluationRun['errorSample'][number];

class InMemoryRunRepository implements ICatalogEvaluationRunRepository {
  private runs: CatalogEvaluationRun[] = [];

  async create(input: CreateRunInput): Promise<CatalogEvaluationRun> {
    const run: CatalogEvaluationRun = {
      id: `run-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      policyVersion: input.targetPolicyVersion,
      status: RunStatus.RUNNING,
      startedAt: new Date(),
      finishedAt: null,
      cursor: null,
      targetPolicyId: input.targetPolicyId,
      targetPolicyVersion: input.targetPolicyVersion,
      baselinePolicyVersion: input.baselinePolicyVersion,
      totalReadySnapshot: input.totalReadySnapshot,
      snapshotCutoff: input.snapshotCutoff,
      processed: 0,
      eligible: 0,
      ineligible: 0,
      errors: 0,
      errorSample: [],
      promotedAt: null,
      promotedBy: null,
    };
    this.runs.push(run);
    return run;
  }

  async findById(id: string): Promise<CatalogEvaluationRun | null> {
    return this.runs.find((r) => r.id === id) ?? null;
  }

  async update(id: string, updates: UpdateRunInput): Promise<void> {
    const run = this.runs.find((r) => r.id === id);
    if (run) {
      Object.assign(run, updates);
    }
  }

  async incrementCounters(id: string, increments: IncrementCountersInput): Promise<void> {
    const run = this.runs.find((r) => r.id === id);
    if (run) {
      if (increments.processed) run.processed += increments.processed;
      if (increments.eligible) run.eligible += increments.eligible;
      if (increments.ineligible) run.ineligible += increments.ineligible;
      if (increments.errors) run.errors += increments.errors;
    }
  }

  async appendError(
    id: string,
    error: { mediaItemId: string; error: string; stack?: string; timestamp: string },
  ): Promise<void> {
    const run = this.runs.find((r) => r.id === id);
    if (run) {
      run.errorSample = [error, ...run.errorSample].slice(0, 10);
    }
  }

  async recordError(
    id: string,
    error: { mediaItemId: string; error: string; stack?: string; timestamp: string },
  ): Promise<void> {
    const run = this.runs.find((r) => r.id === id);
    if (run) {
      run.errors += 1;
      run.errorSample = [error, ...run.errorSample].slice(0, 10);
    }
  }

  async findByPolicyId(policyId: string): Promise<CatalogEvaluationRun[]> {
    return this.runs.filter((r) => r.targetPolicyId === policyId);
  }

  async findByStatus(status: string): Promise<CatalogEvaluationRun[]> {
    return this.runs.filter((r) => r.status === status);
  }

  async findByStatuses(
    statuses: readonly CatalogEvaluationRun['status'][],
  ): Promise<CatalogEvaluationRun[]> {
    return this.runs.filter((r) => statuses.includes(r.status));
  }

  async findAll(options?: { limit?: number; offset?: number }): Promise<CatalogEvaluationRun[]> {
    const limit = options?.limit ?? 20;
    const offset = options?.offset ?? 0;
    return this.runs.slice(offset, offset + limit);
  }

  async aggregateCounters(runId: string): Promise<RunProgressCounters> {
    const run = this.runs.find((r) => r.id === runId);
    if (!run) {
      return { evaluations: 0, processed: 0, eligible: 0, ineligible: 0, review: 0, errors: 0 };
    }
    return {
      evaluations: run.processed,
      processed: run.processed,
      eligible: run.eligible,
      ineligible: run.ineligible,
      review: 0,
      errors: run.errors,
    };
  }

  async syncRunCounters(runId: string): Promise<AggregatedCounters> {
    return this.aggregateCounters(runId);
  }

  async findStaleRunning(cutoff: Date): Promise<Array<{ id: string }>> {
    return this.runs
      .filter((r) => r.status === RunStatus.RUNNING && r.startedAt < cutoff)
      .map((r) => ({ id: r.id }));
  }

  async recordAnomaly(runId: string, anomaly: RunAnomaly): Promise<void> {
    const run = this.runs.find((r) => r.id === runId);
    if (run) {
      run.errorSample = [
        { mediaItemId: 'anomaly', error: JSON.stringify(anomaly), timestamp: anomaly.timestamp },
        ...run.errorSample,
      ].slice(0, 10);
    }
  }

  async transitionToCancelled(
    runId: string,
    fromStatuses: readonly CatalogEvaluationRun['status'][],
  ): Promise<boolean> {
    const run = this.runs.find((r) => r.id === runId);
    if (!run || !fromStatuses.includes(run.status)) {
      return false;
    }
    run.status = RunStatus.CANCELLED;
    run.finishedAt = new Date();
    return true;
  }

  async cancelSuperseded(runId: string, cancellation: RunCancellation): Promise<boolean> {
    const cancelled = await this.transitionToCancelled(runId, [RunStatus.PREPARED]);
    if (cancelled) {
      const run = this.runs.find((r) => r.id === runId)!;
      run.errorSample = [...run.errorSample, cancellation as unknown as ErrorSampleEntry];
    }
    return cancelled;
  }

  async transitionToPrepared(runId: string, counters: AggregatedCounters): Promise<boolean> {
    const run = this.runs.find((r) => r.id === runId);
    if (!run || run.status !== RunStatus.RUNNING) {
      return false;
    }
    run.status = RunStatus.PREPARED;
    run.processed = counters.processed;
    run.eligible = counters.eligible;
    run.ineligible = counters.ineligible;
    run.errors = counters.errors;
    run.finishedAt = new Date();
    return true;
  }

  // Test helper
  clear(): void {
    this.runs = [];
  }
}

// ============================================================================
// In-Memory Evaluation Repository
// ============================================================================

class InMemoryEvaluationRepository implements IMediaCatalogEvaluationRepository {
  private evaluations: MediaCatalogEvaluation[] = [];

  async upsert(evaluation: MediaCatalogEvaluation): Promise<MediaCatalogEvaluation> {
    const idx = this.evaluations.findIndex(
      (e) =>
        e.mediaItemId === evaluation.mediaItemId && e.policyVersion === evaluation.policyVersion,
    );
    if (idx >= 0) {
      this.evaluations[idx] = evaluation;
    } else {
      this.evaluations.push(evaluation);
    }
    return evaluation;
  }

  async findByMediaId(mediaItemId: string): Promise<MediaCatalogEvaluation | null> {
    return this.evaluations.find((e) => e.mediaItemId === mediaItemId) ?? null;
  }

  async findByMediaIdAndPolicyVersion(
    mediaItemId: string,
    policyVersion: number,
  ): Promise<MediaCatalogEvaluation | null> {
    return (
      this.evaluations.find(
        (e) => e.mediaItemId === mediaItemId && e.policyVersion === policyVersion,
      ) ?? null
    );
  }

  async listByPolicyVersion(
    policyVersion: number,
    options?: { limit?: number; offset?: number },
  ): Promise<MediaCatalogEvaluation[]> {
    let result = this.evaluations.filter((e) => e.policyVersion === policyVersion);
    if (options?.offset) result = result.slice(options.offset);
    if (options?.limit) result = result.slice(0, options.limit);
    return result;
  }

  async findByStatus(
    status: EligibilityStatusType,
    options?: { limit?: number; offset?: number },
  ): Promise<MediaCatalogEvaluation[]> {
    let result = this.evaluations.filter((e) => e.status === status);
    if (options?.offset) result = result.slice(options.offset);
    if (options?.limit) result = result.slice(0, options.limit);
    return result;
  }

  async countByStatusAndPolicyVersion(
    policyVersion: number,
  ): Promise<Record<EligibilityStatusType, number>> {
    const counts: Record<EligibilityStatusType, number> = {
      eligible: 0,
      ineligible: 0,
      review: 0,
    };
    for (const e of this.evaluations) {
      if (e.policyVersion === policyVersion) {
        counts[e.status]++;
      }
    }
    return counts;
  }

  async listPolicyVersions(): Promise<number[]> {
    return [...new Set(this.evaluations.map((e) => e.policyVersion))].sort((a, b) => a - b);
  }

  async deleteVersionBatch(policyVersion: number, limit: number): Promise<number> {
    const doomed = this.evaluations
      .filter((e) => e.policyVersion === policyVersion)
      .slice(0, limit);
    this.evaluations = this.evaluations.filter((e) => !doomed.includes(e));
    return doomed.length;
  }

  // Test helper
  clear(): void {
    this.evaluations = [];
  }
}

// ============================================================================
// Mock Queue
// ============================================================================

class MockQueue {
  jobs: Array<{ name: string; data: any; opts?: any }> = [];

  async add(name: string, data: any, opts?: any) {
    this.jobs.push({ name, data, opts });
    return { id: `job-${this.jobs.length}`, name, data };
  }

  async getJobCounts() {
    return { waiting: 0, active: 0, completed: this.jobs.length, failed: 0 };
  }

  clear() {
    this.jobs = [];
  }
}

// ============================================================================
// Mock Guard (bypasses authentication)
// ============================================================================

class MockAdminJwtGuard implements CanActivate {
  canActivate(_context: ExecutionContext): boolean {
    return true;
  }
}

// ============================================================================
// Mock Watch Offers Repository
// ============================================================================

class MockDryRunRepository implements IDryRunRepository {
  private inputs: PolicyEngineInput[] = [];
  private evaluations: Map<string, CurrentEvaluation> = new Map();

  setItems(rows: MediaItemRow[]): void {
    this.inputs = mapRowsToPolicyEngineInputs(rows);
  }

  setEvaluations(evaluations: Map<string, CurrentEvaluation>): void {
    this.evaluations = evaluations;
  }

  async fetchSampleItems(limit: number, _samplePercent: number): Promise<PolicyEngineInput[]> {
    return this.inputs.slice(0, limit);
  }

  async fetchTopItems(limit: number): Promise<PolicyEngineInput[]> {
    return this.inputs.slice(0, limit);
  }

  async fetchByTypeItems(_mediaType: MediaType, limit: number): Promise<PolicyEngineInput[]> {
    return this.inputs.slice(0, limit);
  }

  async fetchByCountryItems(country: string, limit: number): Promise<PolicyEngineInput[]> {
    return this.inputs
      .filter((input) => input.mediaItem.originCountries?.includes(country))
      .slice(0, limit);
  }

  async getCurrentEvaluations(mediaItemIds: string[]): Promise<Map<string, CurrentEvaluation>> {
    const result = new Map<string, CurrentEvaluation>();
    for (const id of mediaItemIds) {
      const eval_ = this.evaluations.get(id);
      if (eval_) {
        result.set(id, eval_);
      }
    }
    return result;
  }

  clear(): void {
    this.inputs = [];
    this.evaluations = new Map();
  }
}

// ============================================================================
// Mock Watch Offers Repository
// ============================================================================

class MockWatchOffersRepository implements IMediaWatchOffersRepository {
  async upsertMany(_mediaItemId: string, _region: string, _offers: any[]): Promise<void> {
    // No-op for tests
  }

  async upsertManyByRegions(_mediaItemId: string, _offers: any[]): Promise<void> {
    // No-op for tests
  }

  async findByMediaItemId(_mediaItemId: string, _options?: any): Promise<any[]> {
    return [];
  }

  async findByTmdbProviderId(_tmdbProviderId: number): Promise<any[]> {
    return [];
  }

  async findByMediaItemIds(_mediaItemIds: string[], _options?: any): Promise<Map<string, any[]>> {
    return new Map();
  }

  async getOffersForMediaBatch(
    _mediaItemIds: string[],
    _options?: any,
  ): Promise<Map<string, any[]>> {
    return new Map();
  }

  async deleteByMediaItemId(_mediaItemId: string): Promise<void> {
    // No-op for tests
  }

  async deleteByMediaItemIdAndRegion(_mediaItemId: string, _region: string): Promise<void> {
    // No-op for tests
  }
}

// ============================================================================
// Mock DB for DiffService
// ============================================================================

function createMockDb() {
  let whereResults: any[] = [];
  let whereCallIndex = 0;
  let executeResults: any[] = [];
  let executeCallIndex = 0;

  const mockDb = {
    select: jest.fn().mockReturnThis(),
    from: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockImplementation(() => {
      const result = whereResults[whereCallIndex] ?? [];
      whereCallIndex++;
      return Promise.resolve(result);
    }),
    limit: jest.fn().mockResolvedValue([]),
    execute: jest.fn().mockImplementation(async () => {
      const result = executeResults[executeCallIndex] ?? { rows: [] };
      executeCallIndex++;
      return result;
    }),
    transaction: jest.fn().mockImplementation(async (callback: (tx: any) => Promise<any>) => {
      // Create a mock transaction context that mimics the db interface
      const txMock = {
        select: jest.fn().mockReturnThis(),
        from: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue([{ version: 1 }]), // active policy
      };
      // Override where to return count for the second query (media items count)
      let callCount = 0;
      txMock.where.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          // First where: active policy query - returns chainable with limit
          return txMock;
        }
        // Second where: count query - returns result directly
        return Promise.resolve([{ count: 1000 }]);
      });
      return callback(txMock);
    }),
    // Helper to set results for tests
    _setWhereResults(results: any[]) {
      whereResults = results;
      whereCallIndex = 0;
    },
    _setExecuteResults(results: any[]) {
      executeResults = results;
      executeCallIndex = 0;
    },
    _reset() {
      whereResults = [];
      whereCallIndex = 0;
      executeResults = [];
      executeCallIndex = 0;
    },
  };

  return mockDb;
}

// ============================================================================
// Mock Diff Repository
// ============================================================================

class MockDiffRepository implements IDiffRepository {
  async computeDiffCounts(
    _targetVersion: number,
    _baselineVersion: number | null,
  ): Promise<DiffCounts> {
    return {
      regressions: 1,
      improvements: 1,
      unchanged: 0,
      stillIneligible: 0,
    };
  }

  async getDiffSamples(
    _targetVersion: number,
    _baselineVersion: number | null,
    type: 'regression' | 'improvement',
    _limit: number,
  ): Promise<DiffSample[]> {
    if (type === 'regression') {
      return [
        {
          mediaItemId: 'item-1',
          title: 'Movie 1',
          trendingScore: 100,
          oldStatus: 'eligible',
          newStatus: 'ineligible',
        },
      ];
    }
    return [
      {
        mediaItemId: 'item-2',
        title: 'Movie 2',
        trendingScore: 90,
        oldStatus: 'ineligible',
        newStatus: 'eligible',
      },
    ];
  }

  async computeReasonBreakdown(
    _targetVersion: number,
    _baselineVersion: number | null,
  ): Promise<ReasonBreakdown> {
    return {
      regressionReasons: { BLOCKED_COUNTRY: 1 },
      improvementReasons: { ALLOWED_COUNTRY: 1 },
    };
  }
}

// ============================================================================
// Mock Policy Activation Repository
// ============================================================================

function createMockPolicyActivationRepository(
  policyRepo: InMemoryPolicyRepository,
  runRepo: InMemoryRunRepository,
): IPolicyActivationRepository {
  return {
    async createRunWithSnapshot(
      input: CreateRunWithSnapshotInput,
    ): Promise<CreateRunWithSnapshotResult> {
      const activePolicy = await policyRepo.findActive();
      const baselinePolicyVersion = activePolicy?.version ?? null;
      const snapshotCutoff = new Date();
      const totalReadySnapshot = 1000; // Mock count

      const run = await runRepo.create({
        targetPolicyId: input.targetPolicyId,
        targetPolicyVersion: input.targetPolicyVersion,
        baselinePolicyVersion,
        totalReadySnapshot,
        snapshotCutoff,
      });

      return {
        runId: run.id,
        baselinePolicyVersion,
        totalReadySnapshot,
        snapshotCutoff,
      };
    },

    async promoteRun(input: PromoteRunInput): Promise<void> {
      await policyRepo.activate(input.targetPolicyId);
      await runRepo.update(input.runId, {
        status: input.newStatus,
        promotedAt: new Date(),
        promotedBy: input.promotedBy,
      });
    },

    async countReadyMediaItems(_cutoffDate: Date): Promise<number> {
      return 1000; // Mock count
    },
  };
}

// ============================================================================
// Mock RunAggregationService
// ============================================================================

function createMockRunAggregationService(runRepo: InMemoryRunRepository) {
  return {
    async aggregateCounters(runId: string) {
      const run = await runRepo.findById(runId);
      if (!run) {
        return {
          evaluations: 0,
          processed: 0,
          eligible: 0,
          ineligible: 0,
          errors: 0,
        };
      }
      return {
        evaluations: run.processed,
        processed: run.processed,
        eligible: run.eligible,
        ineligible: run.ineligible,
        errors: run.errors,
      };
    },
    async syncRunCounters(runId: string) {
      return this.aggregateCounters(runId);
    },
  };
}

// ============================================================================
// Test Context
// ============================================================================

export interface CatalogPolicyE2eContext {
  app: INestApplication;
  policyRepo: InMemoryPolicyRepository;
  runRepo: InMemoryRunRepository;
  evaluationRepo: InMemoryEvaluationRepository;
  dryRunRepo: MockDryRunRepository;
  queue: MockQueue;
  evaluationRetention: EvaluationRetentionService;
  retentionMetrics: { pruned: number; supersededRuns: number };
  mockDb: ReturnType<typeof createMockDb>;
  post: (path: string, body?: any) => request.Test;
  get: (path: string) => request.Test;
  close: () => Promise<void>;
}

export async function createCatalogPolicyApp(): Promise<CatalogPolicyE2eContext> {
  const policyRepo = new InMemoryPolicyRepository();
  const runRepo = new InMemoryRunRepository();
  const evaluationRepo = new InMemoryEvaluationRepository();
  const queue = new MockQueue();
  const mockDb = createMockDb();
  const mockAggregationService = createMockRunAggregationService(runRepo);
  const mockWatchOffersRepo = new MockWatchOffersRepository();
  const mockDryRunRepo = new MockDryRunRepository();
  const mockPolicyActivationRepo = createMockPolicyActivationRepository(policyRepo, runRepo);
  const mockDiffRepo = new MockDiffRepository();
  const retentionMetrics = { pruned: 0, supersededRuns: 0 };

  const moduleFixture: TestingModule = await Test.createTestingModule({
    controllers: [PolicyController, RunController, DryRunController],
    providers: [
      PolicyActivationService,
      DiffService,
      DryRunService,
      CatalogPolicyService,
      { provide: RunAggregationService, useValue: mockAggregationService },
      { provide: CATALOG_POLICY_REPOSITORY, useValue: policyRepo },
      { provide: CATALOG_EVALUATION_RUN_REPOSITORY, useValue: runRepo },
      { provide: POLICY_ACTIVATION_REPOSITORY, useValue: mockPolicyActivationRepo },
      { provide: DIFF_REPOSITORY, useValue: mockDiffRepo },
      { provide: MEDIA_CATALOG_EVALUATION_REPOSITORY, useValue: evaluationRepo },
      { provide: MEDIA_WATCH_OFFERS_REPOSITORY, useValue: mockWatchOffersRepo },
      { provide: DRY_RUN_REPOSITORY, useValue: mockDryRunRepo },
      { provide: dryRunConfig.KEY, useValue: dryRunConfig() },
      { provide: getQueueToken(CATALOG_POLICY_QUEUE), useValue: queue },
      EvaluationRetentionJobs,
      EvaluationRetentionService,
      {
        provide: EVALUATION_RETENTION_METRICS_PORT,
        useValue: {
          recordPruned: (evaluations: number) => (retentionMetrics.pruned += evaluations),
          recordSupersededRuns: (runs: number) => (retentionMetrics.supersededRuns += runs),
        },
      },
      { provide: CLOCK_PORT, useValue: { now: () => new Date() } },
    ],
  })
    .overrideGuard(AdminJwtGuard)
    .useClass(MockAdminJwtGuard)
    .compile();

  const app = moduleFixture.createNestApplication();
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(
    new AllExceptionsFilter(),
    new PolicyActivationExceptionFilter(),
    new DryRunExceptionFilter(),
  );
  app.useGlobalInterceptors(new ResponseInterceptor());

  await app.init();

  const baseUrl = '/api/admin/catalog-policies';

  return {
    app,
    policyRepo,
    runRepo,
    evaluationRepo,
    dryRunRepo: mockDryRunRepo,
    queue,
    evaluationRetention: moduleFixture.get(EvaluationRetentionService),
    retentionMetrics,
    mockDb,
    post: (path: string, body?: any) => {
      const req = request(app.getHttpServer()).post(`${baseUrl}${path}`);
      if (body !== undefined) {
        return req.send(body);
      }
      return req.send({});
    },
    get: (path: string) => request(app.getHttpServer()).get(`${baseUrl}${path}`),
    close: () => app.close(),
  };
}
