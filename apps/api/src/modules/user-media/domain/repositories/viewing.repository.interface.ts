import { type MediaType } from '@/common/enums/media-type.enum';

import { type Viewing, type ViewingHistoryItem } from '../entities/viewing.entity';

export const VIEWING_REPOSITORY = Symbol('VIEWING_REPOSITORY');

export interface ViewingRef {
  userId: string;
  mediaItemId: string;
  viewingId: string;
}

export interface ViewingAt extends ViewingRef {
  watchedAt: Date;
}

export interface NewViewing extends ViewingAt {
  dateKnown: boolean;
  isPast: boolean;
}

export interface ViewingHistoryFilters {
  type?: MediaType;
  search?: string;
}

export const VIEWING_CHANGE = {
  DONE: 'done',
  NOT_A_MOVIE: 'not_a_movie',
  NOT_WATCHED: 'not_watched',
  ID_TAKEN: 'id_taken',
  NOT_FOUND: 'not_found',
  LAST_VIEWING: 'last_viewing',
} as const;

export type ViewingChange = (typeof VIEWING_CHANGE)[keyof typeof VIEWING_CHANGE];

export interface IViewingRepository {
  listForTitle(userId: string, mediaItemId: string): Promise<Viewing[]>;

  add(viewing: NewViewing): Promise<ViewingChange>;

  changeDate(viewing: ViewingAt): Promise<ViewingChange>;

  remove(viewing: ViewingRef): Promise<ViewingChange>;

  listHistory(
    userId: string,
    limit: number,
    offset: number,
    filters: ViewingHistoryFilters,
  ): Promise<ViewingHistoryItem[]>;

  countHistory(userId: string, filters: ViewingHistoryFilters): Promise<number>;
}
