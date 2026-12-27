import { type UserMediaSummary } from '../repositories/user-media-state.repository.interface';

import { type UserMediaState } from './user-media-state.entity';

export interface Viewing {
  id: string;
  number: number;
  watchedAt: Date;
  dateKnown: boolean;
}

export interface ViewingHistoryItem {
  viewing: Viewing;
  mediaItemId: string;
  state: UserMediaState['state'];
  rating: number | null;
  mediaSummary: UserMediaSummary;
}
