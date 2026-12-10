import { type MediaType } from '@/common/enums/media-type.enum';

export interface TitleCreditsRefreshTarget {
  mediaItemId: string;
  tmdbId: number;
  type: MediaType;
  fullCreditsStored: boolean;
}
