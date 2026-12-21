import { Inject, Injectable } from '@nestjs/common';

import { MOVEMENT_WINDOW_DAYS } from '@/modules/insights/domain/constants/movement-windows.constants';
import { movementTargetsOf } from '@/modules/insights/domain/policies/movement-snapshots.policy';
import {
  INSIGHTS_REPOSITORY,
  type InsightsRepository,
} from '@/modules/insights/domain/repositories/insights.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { type RiseFallQuery, type RiseFallResult } from '../types/insights.types';

/**
 * Provides insights about watcher movements for media.
 *
 * Delegates aggregation logic to the insights repository and exposes
 * a simple API for getting biggest risers and fallers over a time window.
 */
@Injectable()
export class InsightsService {
  constructor(
    @Inject(INSIGHTS_REPOSITORY)
    private readonly insightsRepository: InsightsRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  /**
   * Gets biggest risers and fallers for the requested window.
   *
   * @param {RiseFallQuery} query - Query options (window, limit)
   * @returns {Promise<RiseFallResult>} Movements data for the given window
   */
  async getMovements(query: RiseFallQuery): Promise<RiseFallResult> {
    const windowDays = MOVEMENT_WINDOW_DAYS[query.window];

    const { risers, fallers } = await this.insightsRepository.getMovements(
      movementTargetsOf(this.clock.now(), windowDays),
      query.limit,
    );

    return {
      window: query.window,
      region: 'global',
      metric: 'delta',
      risers,
      fallers,
    };
  }
}
