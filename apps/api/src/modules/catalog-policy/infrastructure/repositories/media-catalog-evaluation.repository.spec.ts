import { Test, TestingModule } from '@nestjs/testing';
import { PgDialect } from 'drizzle-orm/pg-core';
import { MediaCatalogEvaluationRepository } from './media-catalog-evaluation.repository';
import { MediaCatalogEvaluation } from '@/modules/catalog-policy/domain/types/policy.types';
import { DatabaseException } from '@/common/exceptions';

/**
 * MediaCatalogEvaluationRepository Tests
 *
 * Tests repository operations with canonical lowercase status values.
 * Note: Legacy toDbStatus conversion has been removed - status values
 * are now stored directly in canonical lowercase format.
 */
describe('MediaCatalogEvaluationRepository', () => {
  let repository: MediaCatalogEvaluationRepository;
  let mockDb: any;

  beforeEach(async () => {
    mockDb = {
      insert: jest.fn().mockReturnThis(),
      values: jest.fn().mockReturnThis(),
      onConflictDoUpdate: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      returning: jest.fn(),
      select: jest.fn().mockReturnThis(),
      from: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      offset: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      execute: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MediaCatalogEvaluationRepository,
        { provide: 'DATABASE_CONNECTION', useValue: mockDb },
      ],
    }).compile();

    repository = module.get<MediaCatalogEvaluationRepository>(MediaCatalogEvaluationRepository);
  });

  describe('upsert with canonical lowercase status', () => {
    it('should store eligible status directly', async () => {
      const evaluation: MediaCatalogEvaluation = {
        mediaItemId: 'media-1',
        status: 'eligible',
        reasons: ['ALLOWED_COUNTRY'],
        relevanceScore: 85,
        policyVersion: 1,
        evaluatedAt: new Date(),
        breakoutRuleId: null,
        context: 'catalog',
      };

      mockDb.returning.mockResolvedValue([
        {
          mediaItemId: 'media-1',
          status: 'eligible',
          reasons: ['ALLOWED_COUNTRY'],
          relevanceScore: 85,
          policyVersion: 1,
          evaluatedAt: new Date(),
          breakoutRuleId: null,
          context: 'catalog',
        },
      ]);

      await repository.upsert(evaluation);

      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'eligible',
          context: 'catalog',
        }),
      );
    });

    it('should store ineligible status directly', async () => {
      const evaluation: MediaCatalogEvaluation = {
        mediaItemId: 'media-2',
        status: 'ineligible',
        reasons: ['BLOCKED_COUNTRY'],
        relevanceScore: 25,
        policyVersion: 1,
        evaluatedAt: new Date(),
        breakoutRuleId: null,
        context: 'catalog',
      };

      mockDb.returning.mockResolvedValue([
        {
          mediaItemId: 'media-2',
          status: 'ineligible',
          reasons: ['BLOCKED_COUNTRY'],
          relevanceScore: 25,
          policyVersion: 1,
          evaluatedAt: new Date(),
          breakoutRuleId: null,
          context: 'catalog',
        },
      ]);

      await repository.upsert(evaluation);

      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'ineligible',
          context: 'catalog',
        }),
      );
    });

    it('should store review status directly', async () => {
      const evaluation: MediaCatalogEvaluation = {
        mediaItemId: 'media-4',
        status: 'review',
        reasons: ['NEUTRAL_COUNTRY'],
        relevanceScore: 60,
        policyVersion: 1,
        evaluatedAt: new Date(),
        breakoutRuleId: null,
        context: 'catalog',
      };

      mockDb.returning.mockResolvedValue([
        {
          mediaItemId: 'media-4',
          status: 'review',
          reasons: ['NEUTRAL_COUNTRY'],
          relevanceScore: 60,
          policyVersion: 1,
          evaluatedAt: new Date(),
          breakoutRuleId: null,
          context: 'catalog',
        },
      ]);

      await repository.upsert(evaluation);

      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'review',
          context: 'catalog',
        }),
      );
    });

    it('should store trending context evaluation', async () => {
      const evaluation: MediaCatalogEvaluation = {
        mediaItemId: 'media-5',
        status: 'eligible',
        reasons: ['ALLOWED_COUNTRY'],
        relevanceScore: 75,
        policyVersion: 1,
        evaluatedAt: new Date(),
        breakoutRuleId: null,
        context: 'trending',
      };

      mockDb.returning.mockResolvedValue([
        {
          mediaItemId: 'media-5',
          status: 'eligible',
          reasons: ['ALLOWED_COUNTRY'],
          relevanceScore: 75,
          policyVersion: 1,
          evaluatedAt: new Date(),
          breakoutRuleId: null,
          context: 'trending',
        },
      ]);

      await repository.upsert(evaluation);

      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'eligible',
          context: 'trending',
        }),
      );
    });
  });

  describe('error handling', () => {
    it('should throw DatabaseException when upsert fails', async () => {
      const evaluation: MediaCatalogEvaluation = {
        mediaItemId: 'media-1',
        status: 'eligible',
        reasons: ['ALLOWED_COUNTRY'],
        relevanceScore: 85,
        policyVersion: 1,
        evaluatedAt: new Date(),
        breakoutRuleId: null,
        context: 'catalog',
      };

      mockDb.returning.mockRejectedValue(new Error('DB Error'));

      await expect(repository.upsert(evaluation)).rejects.toThrow(DatabaseException);
    });
  });

  describe('deleteVersionBatch', () => {
    it('deletes one bounded batch of a single policy version and returns the count', async () => {
      mockDb.execute.mockResolvedValueOnce({ count: 42 });

      const deleted = await repository.deleteVersionBatch(7, 5000);

      const query = new PgDialect().sqlToQuery(mockDb.execute.mock.calls[0][0]);
      expect(deleted).toBe(42);
      const text = query.sql.replace(/\s+/g, ' ');
      expect(text).toContain('WHERE "media_catalog_evaluations"."policy_version" = $1');
      expect(text).toContain(
        'WHERE "catalog_policies"."is_active" AND "catalog_policies"."version" = $2',
      );
      expect(text).toContain('open_run.status IN ($3, $4)');
      expect(query.params).toEqual([7, 7, 'running', 'prepared', 7, 5000]);
    });

    it('wraps database failures', async () => {
      mockDb.execute.mockRejectedValueOnce(new Error('DB Error'));

      await expect(repository.deleteVersionBatch(7, 10)).rejects.toThrow(DatabaseException);
    });
  });

  describe('listPolicyVersions', () => {
    it('returns the distinct versions in order', async () => {
      mockDb.selectDistinct = jest.fn().mockReturnThis();
      mockDb.orderBy.mockResolvedValueOnce([{ policyVersion: 0 }, { policyVersion: 12 }]);

      expect(await repository.listPolicyVersions()).toEqual([0, 12]);
    });
  });
});
