import type {
  FactFixField,
  FixFieldType,
  PictureFixField,
  TextFixField,
} from '../constants/fix.constants';

import type { EpisodeAddress } from './episode-address.entity';
import type { EpisodeAnchor } from './episode-anchor.entity';

export interface FixPlace {
  mediaItemId: string;
  address: EpisodeAddress | null;
}

export interface OurTextAuthor {
  username: string | null;
  changedAt: Date;
}

export interface PlaceText<Field extends FixFieldType = FixFieldType> {
  field: Field;
  text: string | null;
  sourceText: string | null;
  isOurs: boolean;
  changedBy: OurTextAuthor | null;
}

export interface PlaceTexts {
  anchor: EpisodeAnchor | null;
  texts: PlaceText<TextFixField>[];
  pictures: PlaceText<PictureFixField>[];
  facts: PlaceText<FactFixField>[];
  usCertification: string | null;
  trailerCount: number | null;
}
