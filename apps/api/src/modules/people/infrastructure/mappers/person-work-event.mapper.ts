import type * as schema from '@/database/schema';
import { type PersonWorkEvent } from '@/modules/people/domain/entities/person-work-event';

type PersonWorkEventInsert = typeof schema.personWorkEvents.$inferInsert;

export function toPersonWorkEventValues(
  event: PersonWorkEvent,
): Omit<PersonWorkEventInsert, 'id' | 'notifiedAt'> {
  return {
    personId: event.personId,
    mediaType: event.mediaType,
    titleTmdbId: event.titleTmdbId,
    kind: event.kind,
    dedupeKey: event.dedupeKey,
    creditGroups: event.creditGroups,
    jobs: event.jobs,
    character: event.character,
    title: event.title,
    posterPath: event.posterPath,
    releaseDate: event.releaseDate,
    titleStatus: event.titleStatus,
    occurredAt: event.occurredAt,
  };
}
