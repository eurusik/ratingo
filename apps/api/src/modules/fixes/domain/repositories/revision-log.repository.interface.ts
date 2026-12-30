import type { FixReviewModeType } from '../constants/fix.constants';
import type { OverrideStateType } from '../constants/override.constants';
import type { RevisionPicture, RevisionRecord } from '../entities/revision-record.entity';
import type { LoggedTrailer } from '../entities/trailer.entity';
import type { RevisionLink } from '../policies/revision-history.policy';

export interface RevisionPageQuery {
  mediaItemId: string | null;
  onlyReverted: boolean;
  search: string | null;
  afterId: string | null;
  limit: number;
}

export interface RevisionPage {
  revisions: RevisionRecord[];
  nextId: string | null;
}

export interface LoggedChange extends RevisionLink {
  record: RevisionRecord;
  fix: { reviewMode: FixReviewModeType; authorId: string | null } | null;
}

export interface OverrideHistory {
  state: OverrideStateType;
  headSeq: number;
  sourcePicture: RevisionPicture | null;
  sourceTrailer: LoggedTrailer | null;
  changes: LoggedChange[];
}

export interface IRevisionLogRepository {
  list(query: RevisionPageQuery): Promise<RevisionPage>;
  findHistory(revisionId: string): Promise<OverrideHistory | null>;
}

export const REVISION_LOG_REPOSITORY = Symbol('REVISION_LOG_REPOSITORY');
