import { type UserMediaSummary } from '../repositories/user-media-state.repository.interface';

import { type ActiveRewatch } from './rewatch.entity';

interface UpNextEpisode {
  id: string;
  season: number;
  episode: number;
  airDate: Date | null;
  airedFrom: Date | null;
}

export interface AiredUpNextEpisode extends UpNextEpisode {
  airDate: Date;
  airedFrom: Date;
}

export interface UpNextCandidate {
  mediaSummary: UserMediaSummary;
  episode: UpNextEpisode;
  remainingAired: number;
  nextAirDate: Date | null;
  isSeasonFinale: boolean;
  lastWatchedAt: Date | null;
  rewatch: ActiveRewatch | null;
}

export interface UpNextItem extends UpNextCandidate {
  episode: AiredUpNextEpisode;
  isNew: boolean;
}

export interface UpNextList {
  items: UpNextItem[];
  total: number;
}
