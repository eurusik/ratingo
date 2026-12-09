import { type MediaType } from '@/common/enums/media-type.enum';
import { type CreditGroup } from '@/modules/people/domain/constants/credit-group';
import { type WorkEventKind } from '@/modules/people/domain/constants/work-event-kind';
import { type EventFeedCandidate } from '@/modules/people/domain/entities/person-event-feed';

export interface EventFeedCandidateRow {
  personTmdbId: number;
  personName: string;
  personProfilePath: string | null;
  personIsAdult: boolean;
  followedAt: Date;
  notifyGroups: string[] | null;
  kind: string;
  mediaType: MediaType;
  titleTmdbId: number;
  creditGroups: string[] | null;
  jobs: string[] | null;
  character: string | null;
  title: string;
  posterPath: string | null;
  releaseDate: string | null;
  titleStatus: string | null;
  occurredAt: Date;
  mediaItemId: string | null;
  mediaSlug: string | null;
}

export function toEventFeedCandidate(row: EventFeedCandidateRow): EventFeedCandidate {
  return {
    personTmdbId: row.personTmdbId,
    personName: row.personName,
    personProfilePath: row.personProfilePath,
    personIsAdult: row.personIsAdult,
    followedAt: row.followedAt,
    notifyGroups: row.notifyGroups as CreditGroup[] | null,
    kind: row.kind as WorkEventKind,
    mediaType: row.mediaType,
    titleTmdbId: row.titleTmdbId,
    creditGroups: (row.creditGroups ?? []) as CreditGroup[],
    jobs: row.jobs ?? [],
    character: row.character,
    title: row.title,
    posterPath: row.posterPath,
    releaseDate: row.releaseDate,
    titleStatus: row.titleStatus,
    occurredAt: row.occurredAt,
    media:
      row.mediaItemId !== null && row.mediaSlug !== null
        ? { id: row.mediaItemId, slug: row.mediaSlug }
        : null,
  };
}
