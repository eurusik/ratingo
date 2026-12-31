import type { FixFieldType } from '../constants/fix.constants';
import type { OverrideStateType } from '../constants/override.constants';
import type { StoredTitle } from '../entities/title-identity.entity';

export interface HealedTitle {
  healedIds: string[];
  sourceChangedIds: string[];
  leftForSync: number;
  needsResync: boolean;
}

export interface IOverrideRepository {
  findTitlesWithOurTexts(page: { after: string | null; limit: number }): Promise<StoredTitle[]>;
  healTitle(title: StoredTitle, now: Date): Promise<HealedTitle>;
  findSourceValues(
    mediaItemIds: readonly string[],
    field: FixFieldType,
  ): Promise<ReadonlyMap<string, string>>;
  countByState(state: OverrideStateType): Promise<number>;
}

export const OVERRIDE_REPOSITORY = Symbol('OVERRIDE_REPOSITORY');
