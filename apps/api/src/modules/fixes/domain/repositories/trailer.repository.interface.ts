import type { KnownTrailer, TitleTrailers } from '../entities/trailer.entity';
import type { TrailerChange } from '../policies/trailer-change.policy';

import type { ChangedTitle, SavedChange } from './fix.repository.interface';

export interface TrailerFixCommand {
  mediaItemId: string;
  key: string;
  expectedHeadSeq: number;
  change: TrailerChange;
  clientKey: string;
  actorId: string;
  now: Date;
}

export interface SavedTrailerFix {
  title: ChangedTitle;
  change: SavedChange | null;
  trailers: TitleTrailers;
}

export interface ITrailerRepository {
  list(mediaItemId: string): Promise<TitleTrailers>;
  find(mediaItemId: string, key: string): Promise<KnownTrailer>;
  publish(command: TrailerFixCommand): Promise<SavedTrailerFix>;
}

export const TRAILER_REPOSITORY = Symbol('TRAILER_REPOSITORY');
