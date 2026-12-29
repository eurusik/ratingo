import type { MediaType } from '@/common/enums/media-type.enum';

export interface TitleIdentity {
  type: MediaType;
  tmdbId: number;
}

export interface StoredTitle extends TitleIdentity {
  mediaItemId: string;
}
