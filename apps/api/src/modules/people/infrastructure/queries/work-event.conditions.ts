import {
  and,
  arrayOverlaps,
  eq,
  exists,
  isNull,
  lt,
  not,
  notExists,
  or,
  sql,
  type AnyColumn,
  type SQL,
} from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import * as schema from '@/database/schema';
import {
  CATALOG_PRESENCE,
  type CatalogPresence,
} from '@/modules/people/domain/constants/catalog-presence';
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

export function catalogTitleOf(mediaType: AnyColumn, titleTmdbId: AnyColumn): SQL {
  return and(eq(mediaItems.type, mediaType), eq(mediaItems.tmdbId, titleTmdbId)) as SQL;
}

export function readyCatalogTitleOf(mediaType: AnyColumn, titleTmdbId: AnyColumn): SQL {
  return and(catalogTitleOf(mediaType, titleTmdbId), isReadyCatalogItem()) as SQL;
}

export function joinedTitleNotReady(): SQL {
  return or(isNull(mediaItems.id), not(isReadyCatalogItem())) as SQL;
}

export function joinedTitlePresence(): SQL<CatalogPresence> {
  return sql<CatalogPresence>`case when ${isNull(mediaItems.id)} then ${CATALOG_PRESENCE.ABSENT} when ${isReadyCatalogItem()} then ${CATALOG_PRESENCE.READY} else ${CATALOG_PRESENCE.UNAVAILABLE} end`;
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

export function followerWantsEvent(db: Database): SQL {
  return exists(
    db
      .select({ one: sql`1` })
      .from(userPersonFollows)
      .where(
        and(
          eq(userPersonFollows.personId, personWorkEvents.personId),
          lt(userPersonFollows.createdAt, personWorkEvents.occurredAt),
          followWantsGroups(personWorkEvents.creditGroups),
        ),
      ),
  );
}

export function followerWantsCredit(db: Database): SQL {
  return exists(
    db
      .select({ one: sql`1` })
      .from(userPersonFollows)
      .where(
        and(
          eq(userPersonFollows.personId, personCredits.personId),
          followWantsGroups(personCredits.creditGroups),
        ),
      ),
  );
}

function followWantsGroups(creditGroups: AnyColumn): SQL {
  return or(
    isNull(userPersonFollows.notifyGroups),
    arrayOverlaps(userPersonFollows.notifyGroups, creditGroups),
  ) as SQL;
}
