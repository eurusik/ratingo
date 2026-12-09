import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { chunksOf } from '@/common/utils/array.utils';
import * as schema from '@/database/schema';
import { type PersonWorkEvent } from '@/modules/people/domain/entities/person-work-event';

import { toPersonWorkEventValues } from '../mappers/person-work-event.mapper';

const EVENT_WRITE_CHUNK_SIZE = 200;

const { personWorkEvents } = schema;

type EventWriter = Pick<PostgresJsDatabase<typeof schema>, 'insert'>;

export async function insertWorkEvents(
  writer: EventWriter,
  events: readonly PersonWorkEvent[],
): Promise<number> {
  let written = 0;
  for (const chunk of chunksOf(events, EVENT_WRITE_CHUNK_SIZE)) {
    const rows = await writer
      .insert(personWorkEvents)
      .values(chunk.map(toPersonWorkEventValues))
      .onConflictDoNothing({
        target: [
          personWorkEvents.personId,
          personWorkEvents.mediaType,
          personWorkEvents.titleTmdbId,
          personWorkEvents.kind,
          personWorkEvents.dedupeKey,
        ],
      })
      .returning({ id: personWorkEvents.id });
    written += rows.length;
  }
  return written;
}
