import { type ActiveRewatch, type RewatchProgress } from '../entities/rewatch.entity';
import { type UserMediaState } from '../entities/user-media-state.entity';

import { type ViewingRef } from './viewing.repository.interface';

export const REWATCH_REPOSITORY = Symbol('REWATCH_REPOSITORY');

export const REWATCH_CHANGE = {
  DONE: 'done',
  NOT_A_SHOW: 'not_a_show',
  NOT_WATCHED: 'not_watched',
  NO_EPISODES: 'no_episodes',
  ANOTHER_ACTIVE: 'another_active',
  ID_TAKEN: 'id_taken',
  NOT_FOUND: 'not_found',
} as const;

export type RewatchChange = (typeof REWATCH_CHANGE)[keyof typeof REWATCH_CHANGE];

export interface StateTransition {
  previous: UserMediaState['state'];
  current: UserMediaState['state'];
}

export interface RewatchOutcome {
  change: RewatchChange;
  transition: StateTransition | null;
}

export interface EpisodeMarks {
  userId: string;
  mediaItemId: string;
  episodeIds: readonly string[];
}

export interface EpisodeMarksOutcome {
  firstWatchEpisodeIds: string[];
  transition: StateTransition | null;
}

export interface IRewatchRepository {
  findActive(userId: string, mediaItemIds: readonly string[]): Promise<Map<string, ActiveRewatch>>;

  findProgress(userId: string, showId: string, asOf: Date): Promise<RewatchProgress | null>;

  start(rewatch: ViewingRef, at: Date): Promise<RewatchOutcome>;

  stop(rewatch: ViewingRef, at: Date): Promise<RewatchOutcome>;

  cancel(rewatch: ViewingRef, at: Date): Promise<RewatchOutcome>;

  markWatched(marks: EpisodeMarks, at: Date): Promise<EpisodeMarksOutcome>;

  markUnwatched(marks: EpisodeMarks): Promise<EpisodeMarksOutcome>;
}
