import type { StillEdit } from '../entities/still.entity';
import type { TitleIdentity } from '../entities/title-identity.entity';

import type { ChangedTitle, SavedChange } from './fix.repository.interface';

export interface StillFixCommand {
  mediaItemId: string;
  path: string;
  isHidden: boolean;
  expectedHeadSeq: number;
  clientKey: string;
  actorId: string;
  now: Date;
}

export interface EditedStills {
  title: TitleIdentity;
  edits: StillEdit[];
  backdropPaths: string[];
}

export interface SavedStillFix {
  title: ChangedTitle;
  change: SavedChange | null;
}

export interface IStillRepository {
  findEdits(mediaItemId: string): Promise<EditedStills>;
  publish(command: StillFixCommand): Promise<SavedStillFix>;
}

export const STILL_REPOSITORY = Symbol('STILL_REPOSITORY');
