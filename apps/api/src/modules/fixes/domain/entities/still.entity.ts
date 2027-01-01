import type { TitleStill } from '@/modules/shared/contracts';

import type { StillChangeKindType } from '../constants/still.constants';

import type { OurTextAuthor } from './fix-place.entity';

export interface StillEdit {
  path: string;
  isHidden: boolean;
  headSeq: number;
  changedBy: OurTextAuthor | null;
}

export interface ModeratedStill extends TitleStill {
  headSeq: number;
  changedBy: OurTextAuthor | null;
}

export interface ModeratedStills {
  shown: ModeratedStill[];
  hidden: ModeratedStill[];
}

export interface RevisionStill {
  path: string;
  kind: StillChangeKindType;
}
