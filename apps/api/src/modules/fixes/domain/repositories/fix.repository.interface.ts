import type { FixFieldType } from '../constants/fix.constants';
import type { EpisodeAnchor } from '../entities/episode-anchor.entity';
import type { FixPlace, PlaceTexts } from '../entities/fix-place.entity';
import type { RevisionReason } from '../entities/override-revision.entity';
import type { TitleIdentity } from '../entities/title-identity.entity';
import type { ChosenImage, ImageLanguageChange } from '../entities/title-image.entity';

export interface DirectChange {
  field: FixFieldType;
  seen: string | null;
  value: string | null;
  language?: string;
}

export interface DirectFixCommand {
  place: FixPlace;
  anchor: EpisodeAnchor | null;
  changes: readonly DirectChange[];
  images: readonly ChosenImage[];
  clientKey: string;
  actorId: string;
  now: Date;
}

export interface RevertCommand {
  revisionId: string;
  expectedHeadSeq: number;
  reason: RevisionReason;
  actorId: string;
  now: Date;
}

export interface SavedChange {
  field: FixFieldType;
  overrideId: string;
  revisionId: string;
  seq: number;
}

export interface ChangedTitle extends TitleIdentity {
  slug: string;
}

export interface SavedFix {
  title: ChangedTitle;
  changes: SavedChange[];
  languageChanges: ImageLanguageChange[];
}

export interface SavedRevert {
  title: ChangedTitle;
  change: SavedChange;
}

export interface IFixRepository {
  describePlace(place: FixPlace): Promise<PlaceTexts>;
  publishDirectly(command: DirectFixCommand): Promise<SavedFix>;
  revert(command: RevertCommand): Promise<SavedRevert>;
}

export const FIX_REPOSITORY = Symbol('FIX_REPOSITORY');
