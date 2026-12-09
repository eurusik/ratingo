import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, gte, inArray, isNull, or, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { MediaType } from '@/common/enums/media-type.enum';
import { chunksOf } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  type CatalogStatuses,
  type ImportableCredit,
  type NextAirings,
  type NotifiableTitle,
  type PersonWorkEvent,
} from '@/modules/people/domain/entities/person-work-event';
import {
  type IPersonWorkEventRepository,
  type OpenTitleCredit,
} from '@/modules/people/domain/repositories/person-work-event.repository.interface';
import {
  personCreditKeyOf,
  type PersonCreditKey,
} from '@/modules/people/domain/utils/person-credit-key';

import { toPersonCredit } from '../mappers/person-row.mapper';
import { isReadyCatalogItem } from '../queries/shared/catalog-title.conditions';
import { nextAiringAfter } from '../queries/show-next-airing.sql';
import { insertWorkEvents } from '../queries/work-event-insert';
import {
  catalogTitleOf,
  followerWantsCredit,
  followerWantsEvent,
  joinedTitleNotReady,
  joinedTitlePresence,
  withoutAnnouncedEvent,
} from '../queries/work-event.conditions';

const TITLE_LOOKUP_CHUNK_SIZE = 200;

const { mediaItems, movies, people, personCredits, personWorkEvents, shows } = schema;

const lastOccurredAt = sql<Date>`max(${personWorkEvents.occurredAt})`.mapWith(
  personWorkEvents.occurredAt,
);

@Injectable()
export class DrizzlePersonWorkEventRepository implements IPersonWorkEventRepository {
  private readonly logger = new Logger(DrizzlePersonWorkEventRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findCatalogStatuses(titles: readonly PersonCreditKey[]): Promise<CatalogStatuses> {
    const statuses = new Map<string, string | null>();
    for (const chunk of chunksOf(titles, TITLE_LOOKUP_CHUNK_SIZE)) {
      const rows = await withDbError(
        'find catalog statuses of person titles',
        this.logger,
        () =>
          this.db
            .select({
              mediaType: mediaItems.type,
              titleTmdbId: mediaItems.tmdbId,
              status: sql<string | null>`coalesce(${movies.status}, ${shows.status})`,
            })
            .from(mediaItems)
            .leftJoin(movies, eq(movies.mediaItemId, mediaItems.id))
            .leftJoin(shows, eq(shows.mediaItemId, mediaItems.id))
            .where(
              and(
                isReadyCatalogItem(),
                or(
                  ...chunk.map((title) =>
                    and(
                      eq(mediaItems.type, title.mediaType),
                      eq(mediaItems.tmdbId, title.titleTmdbId),
                    ),
                  ),
                ),
              ),
            ),
        { titles: chunk.length },
      );
      for (const row of rows) {
        statuses.set(personCreditKeyOf(row), row.status);
      }
    }
    return statuses;
  }

  async findNextAirings(titles: readonly PersonCreditKey[], after: Date): Promise<NextAirings> {
    const showTmdbIds = titles
      .filter((title) => title.mediaType === MediaType.SHOW)
      .map((title) => title.titleTmdbId);
    const airings = new Map<string, string>();
    for (const chunk of chunksOf(showTmdbIds, TITLE_LOOKUP_CHUNK_SIZE)) {
      const rows = await withDbError(
        'find next airings of person shows',
        this.logger,
        () =>
          this.db
            .select({ titleTmdbId: mediaItems.tmdbId, nextAiring: nextAiringAfter(after) })
            .from(mediaItems)
            .innerJoin(shows, eq(shows.mediaItemId, mediaItems.id))
            .where(
              and(
                isReadyCatalogItem(),
                eq(mediaItems.type, MediaType.SHOW),
                inArray(mediaItems.tmdbId, chunk),
              ),
            ),
        { titles: chunk.length },
      );
      for (const { titleTmdbId, nextAiring } of rows) {
        if (nextAiring !== null) {
          airings.set(personCreditKeyOf({ mediaType: MediaType.SHOW, titleTmdbId }), nextAiring);
        }
      }
    }
    return airings;
  }

  async insertEvents(events: readonly PersonWorkEvent[]): Promise<number> {
    return withDbError('insert person work events', this.logger, () =>
      insertWorkEvents(this.db, events),
    );
  }

  async findOpenCreditsOfTitle(title: PersonCreditKey): Promise<OpenTitleCredit[]> {
    const rows = await withDbError(
      'find open person credits of a title',
      this.logger,
      () =>
        this.db
          .select({ credit: personCredits, isAdult: people.isAdult })
          .from(personCredits)
          .innerJoin(people, eq(people.id, personCredits.personId))
          .where(
            and(
              eq(personCredits.mediaType, title.mediaType),
              eq(personCredits.titleTmdbId, title.titleTmdbId),
              eq(personCredits.isBaseline, false),
              withoutAnnouncedEvent(this.db),
            ),
          )
          .orderBy(asc(personCredits.id)),
      { ...title },
    );
    return rows.map(({ credit, isAdult }) => ({
      person: { id: credit.personId, isAdult },
      credit: toPersonCredit(credit),
      firstSeenAt: credit.firstSeenAt,
    }));
  }

  async findFollowedOpenCreditsNotReady(
    personId: string,
    firstSeenSince: Date,
  ): Promise<ImportableCredit[]> {
    const rows = await withDbError(
      'find open person credits outside the catalog',
      this.logger,
      () =>
        this.db
          .select({ credit: personCredits, catalogPresence: joinedTitlePresence() })
          .from(personCredits)
          .leftJoin(mediaItems, catalogTitleOf(personCredits.mediaType, personCredits.titleTmdbId))
          .where(
            and(
              eq(personCredits.personId, personId),
              eq(personCredits.isBaseline, false),
              gte(personCredits.firstSeenAt, firstSeenSince),
              joinedTitleNotReady(),
              withoutAnnouncedEvent(this.db),
              followerWantsCredit(this.db),
            ),
          )
          .orderBy(asc(personCredits.id)),
      { personId },
    );
    return rows.map(({ credit, catalogPresence }) => ({
      credit: toPersonCredit(credit),
      firstSeenAt: credit.firstSeenAt,
      catalogPresence,
    }));
  }

  async findNotifiableTitles(personId: string, occurredSince: Date): Promise<NotifiableTitle[]> {
    return withDbError(
      'find notifiable titles of a person',
      this.logger,
      () =>
        this.db
          .select({
            mediaType: personWorkEvents.mediaType,
            titleTmdbId: personWorkEvents.titleTmdbId,
            catalogPresence: joinedTitlePresence(),
            lastOccurredAt,
          })
          .from(personWorkEvents)
          .leftJoin(
            mediaItems,
            catalogTitleOf(personWorkEvents.mediaType, personWorkEvents.titleTmdbId),
          )
          .where(
            and(
              eq(personWorkEvents.personId, personId),
              isNull(personWorkEvents.notifiedAt),
              gte(personWorkEvents.occurredAt, occurredSince),
              followerWantsEvent(this.db),
            ),
          )
          .groupBy(personWorkEvents.mediaType, personWorkEvents.titleTmdbId, mediaItems.id)
          .orderBy(asc(personWorkEvents.mediaType), asc(personWorkEvents.titleTmdbId)),
      { personId },
    );
  }

  async hasNotifiableEvents(title: PersonCreditKey, occurredSince: Date): Promise<boolean> {
    const rows = await withDbError(
      'check notifiable events of a title',
      this.logger,
      () =>
        this.db
          .select({ id: personWorkEvents.id })
          .from(personWorkEvents)
          .where(
            and(
              eq(personWorkEvents.mediaType, title.mediaType),
              eq(personWorkEvents.titleTmdbId, title.titleTmdbId),
              isNull(personWorkEvents.notifiedAt),
              gte(personWorkEvents.occurredAt, occurredSince),
              followerWantsEvent(this.db),
            ),
          )
          .limit(1),
      { ...title },
    );
    return rows.length > 0;
  }
}
