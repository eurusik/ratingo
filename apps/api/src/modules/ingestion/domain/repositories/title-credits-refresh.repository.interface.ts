import { type MediaType } from '@/common/enums/media-type.enum';

export interface TitleCreditsRefreshTarget {
  mediaItemId: string;
  tmdbId: number;
  type: MediaType;
  fullCreditsStored: boolean;
}

export interface ITitleCreditsRefreshRepository {
  findTarget(mediaItemId: string): Promise<TitleCreditsRefreshTarget | null>;
  findTitlesWithoutCredits(): Promise<string[]>;
}

export const TITLE_CREDITS_REFRESH_REPOSITORY = Symbol('TITLE_CREDITS_REFRESH_REPOSITORY');
