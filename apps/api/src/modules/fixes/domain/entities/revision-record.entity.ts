import type { MediaType } from '@/common/enums/media-type.enum';

import type { FixReasonType } from '../constants/fix.constants';
import type { RevisionOriginType } from '../constants/override.constants';

import type { TextPlace } from './catalog-text.entity';
import type { RevisionReason } from './override-revision.entity';
import type { RevisionStill } from './still.entity';
import type { LoggedTrailer, RevisionTrailer } from './trailer.entity';

export interface RevisionActor {
  id: string;
  username: string;
  avatarUrl: string | null;
  isProfilePublic: boolean;
}

export interface RevisionTitle {
  id: string;
  type: MediaType;
  slug: string;
  title: string;
  posterPath: string | null;
}

export interface RevisionPicture {
  path: string;
  language: string | null;
}

export interface RevisionRecord extends TextPlace {
  id: string;
  seq: number;
  origin: RevisionOriginType;
  title: RevisionTitle;
  textBefore: string | null;
  pictureBefore: RevisionPicture | null;
  isBeforeOurs: boolean;
  textAfter: string | null;
  pictureAfter: RevisionPicture | null;
  isAfterOurs: boolean;
  trailer: RevisionTrailer | null;
  still: RevisionStill | null;
  actor: RevisionActor | null;
  reason: RevisionReason | null;
  isReverted: boolean;
  createdAt: Date;
}

export interface RevisionDetails {
  revision: RevisionRecord;
  headSeq: number;
  laterChanges: RevisionRecord[];
  canRevert: boolean;
  needsReason: boolean;
  allowedReasons: readonly FixReasonType[];
  restoredPicture: RevisionPicture | null;
  restoredTrailer: LoggedTrailer | null;
}
