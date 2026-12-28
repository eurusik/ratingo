import type { OverrideStateType } from '../constants/override.constants';
import type {
  EpisodeTextOverride,
  MediaTextOverride,
  StoredOverride,
} from '../entities/stored-override.entity';
import type { StoredTitle } from '../entities/title-identity.entity';

type TargetOf<Override extends StoredOverride> = Pick<
  Override,
  'mediaItemId' | 'field' | 'address'
>;

export type OverrideTarget = TargetOf<MediaTextOverride> | TargetOf<EpisodeTextOverride>;

export interface PublishCommand {
  target: OverrideTarget;
  value: string | null;
  actorId: string;
  now: Date;
}

export interface PublishedOverride {
  overrideId: string;
  seq: number;
}

export interface HealedTitle {
  healedIds: string[];
  sourceChangedIds: string[];
  leftForSync: number;
}

export interface IOverrideRepository {
  publish(command: PublishCommand): Promise<PublishedOverride | null>;
  findTitlesWithOurTexts(page: { after: string | null; limit: number }): Promise<StoredTitle[]>;
  healTitle(title: StoredTitle, now: Date): Promise<HealedTitle>;
  countByState(state: OverrideStateType): Promise<number>;
}

export const OVERRIDE_REPOSITORY = Symbol('OVERRIDE_REPOSITORY');
