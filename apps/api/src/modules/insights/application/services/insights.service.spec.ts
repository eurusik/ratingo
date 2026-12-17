import { Test, TestingModule } from '@nestjs/testing';
import { InsightsService } from './insights.service';
import { INSIGHTS_REPOSITORY } from '@/modules/insights/domain/repositories/insights.repository.interface';
import { movementTargetsOf } from '@/modules/insights/domain/policies/movement-snapshots.policy';
import { CLOCK_PORT } from '@/modules/shared/clock';

import { RiseFallQuery } from '../types/insights.types';

const NOW = new Date('2026-12-17T15:30:00Z');

describe('InsightsService', () => {
  let service: InsightsService;
  let repository: any;

  beforeEach(async () => {
    repository = {
      getMovements: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InsightsService,
        { provide: INSIGHTS_REPOSITORY, useValue: repository },
        { provide: CLOCK_PORT, useValue: { now: () => NOW } },
      ],
    }).compile();

    service = module.get<InsightsService>(InsightsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getMovements', () => {
    it('should map window parameter correctly and return data', async () => {
      const mockResult = { risers: [], fallers: [] };
      repository.getMovements.mockResolvedValue(mockResult);

      const query: RiseFallQuery = { window: '90d', limit: 10 };
      const result = await service.getMovements(query);

      expect(repository.getMovements).toHaveBeenCalledWith(movementTargetsOf(NOW, 90), 10);
      expect(result).toEqual({
        window: '90d',
        region: 'global',
        metric: 'delta',
        risers: [],
        fallers: [],
      });
    });

    it('should use default window days for unknown window', async () => {
      const mockResult = { risers: [], fallers: [] };
      repository.getMovements.mockResolvedValue(mockResult);

      const query: RiseFallQuery = { window: '30d', limit: 5 };
      const result = await service.getMovements(query);

      expect(repository.getMovements).toHaveBeenCalledWith(movementTargetsOf(NOW, 30), 5);
      expect(result.window).toBe('30d');
    });
  });
});
