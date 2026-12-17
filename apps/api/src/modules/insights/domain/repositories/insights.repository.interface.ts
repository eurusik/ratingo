import { type RiseFallItem } from '../models/rise-fall.model';
import { type MovementTargets } from '../policies/movement-snapshots.policy';

/**
 * Repository contract for Insights data.
 */
export interface InsightsRepository {
  /**
   * Returns biggest risers and fallers by watchers delta.
   *
   * @param {MovementTargets} targets - The days compared: today, W and 2W days before
   * @param {number} limit - Max items per group
   * @returns {Promise<{ risers: RiseFallItem[]; fallers: RiseFallItem[] }>} Movements payload
   */
  getMovements(
    targets: MovementTargets,
    limit: number,
  ): Promise<{ risers: RiseFallItem[]; fallers: RiseFallItem[] }>;
}

/**
 * Injection token for the Insights repository.
 */
export const INSIGHTS_REPOSITORY = Symbol('INSIGHTS_REPOSITORY');
