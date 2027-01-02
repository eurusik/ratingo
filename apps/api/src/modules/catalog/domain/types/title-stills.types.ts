import { type MediaType } from '@/common/enums/media-type.enum';
import { type TitleStill } from '@/modules/shared/contracts';

export interface StillsOwner {
  mediaItemId: string;
  tmdbId: number;
  type: MediaType;
}

export interface TitleStills {
  total: number;
  items: TitleStill[];
}
