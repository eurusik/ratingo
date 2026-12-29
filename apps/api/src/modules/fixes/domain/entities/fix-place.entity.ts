import type { FixFieldType } from '../constants/fix.constants';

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

export interface PlaceText {
  field: FixFieldType;
  text: string | null;
  sourceText: string | null;
  isOurs: boolean;
  changedBy: OurTextAuthor | null;
}

export interface PlaceTexts {
  anchor: EpisodeAnchor | null;
  texts: PlaceText[];
}
