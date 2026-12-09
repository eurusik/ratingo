import { and, eq, exists, isNull, lt, notExists, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import * as schema from '@/database/schema';
import { WORK_EVENT_KIND } from '@/modules/people/domain/constants/work-event-kind';
import { ANNOUNCED_EVENT_DEDUPE_KEY } from '@/modules/people/domain/constants/work-event.constants';

type Database = PostgresJsDatabase<typeof schema>;

const { mediaItems, personCredits, personWorkEvents, userPersonFollows } = schema;

export function isReadyCatalogItem(): SQL {
  return and(
    isNull(mediaItems.deletedAt),
    eq(mediaItems.ingestionStatus, IngestionStatus.READY),
  ) as SQL;
}

export function readyCatalogTitleOf(mediaType: AnyColumn, titleTmdbId: AnyColumn): SQL {
  return and(
    eq(mediaItems.type, mediaType),
    eq(mediaItems.tmdbId, titleTmdbId),
    isReadyCatalogItem(),
  ) as SQL;
}

export function withoutAnnouncedEvent(db: Database): SQL {
  return notExists(
    db
      .select({ one: sql`1` })
      .from(personWorkEvents)
      .where(
        and(
          eq(personWorkEvents.personId, personCredits.personId),
          eq(personWorkEvents.mediaType, personCredits.mediaType),
          eq(personWorkEvents.titleTmdbId, personCredits.titleTmdbId),
          eq(personWorkEvents.kind, WORK_EVENT_KIND.ANNOUNCED),
          eq(personWorkEvents.dedupeKey, ANNOUNCED_EVENT_DEDUPE_KEY),
        ),
      ),
  );
}

export function followedBeforeEvent(db: Database): SQL {
  return exists(
    db
      .select({ one: sql`1` })
      .from(userPersonFollows)
      .where(
        and(
          eq(userPersonFollows.personId, personWorkEvents.personId),
          lt(userPersonFollows.createdAt, personWorkEvents.occurredAt),
        ),
      ),
  );
}

export function personIsFollowed(db: Database, personId: string): SQL {
  return exists(
    db
      .select({ one: sql`1` })
      .from(userPersonFollows)
      .where(eq(userPersonFollows.personId, personId)),
  );
}
