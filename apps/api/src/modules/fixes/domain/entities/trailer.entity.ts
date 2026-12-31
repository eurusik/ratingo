import type { VideoSiteEnum, VideoTypeEnum } from '@/common/enums/video.enum';

import type { TrailerChangeKindType, TrailerStatusType } from '../constants/trailer.constants';

import type { OurTextAuthor } from './fix-place.entity';

export interface SourceVideo {
  key: string;
  name: string;
  site: VideoSiteEnum;
  type: VideoTypeEnum;
  official: boolean;
  language: string;
  country?: string;
}

export interface TrailerText {
  name: string;
  language: string;
}

export interface TrailerValue extends TrailerText {
  isAdded: boolean;
  isHidden: boolean;
}

export interface TrailerSummary extends TrailerText {
  key: string;
  isAdded: boolean;
  isEdited: boolean;
}

export interface ModeratedTrailer extends TrailerSummary {
  headSeq: number;
  changedBy: OurTextAuthor | null;
}

export interface TitleTrailers {
  shown: ModeratedTrailer[];
  hidden: ModeratedTrailer[];
  originalLanguage: string | null;
}

export interface KnownTrailer {
  status: TrailerStatusType;
  text: TrailerText | null;
  headSeq: number;
}

export interface LoggedTrailer extends TrailerText {
  isHidden: boolean;
}

export interface RevisionTrailer {
  key: string;
  kind: TrailerChangeKindType;
  before: LoggedTrailer | null;
  after: LoggedTrailer | null;
}
