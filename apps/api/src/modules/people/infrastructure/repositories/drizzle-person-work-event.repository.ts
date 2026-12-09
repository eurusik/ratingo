import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, isNull, or, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { chunksOf } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { type PersonCredit } from '@/modules/people/domain/entities/person-credit';
import { type PersonWorkEvent } from '@/modules/people/domain/entities/person-work-event';
import { type CatalogStatuses } from '@/modules/people/domain/entities/person-work-event';
import {
  type IPersonWorkEventRepository,
  type NotifiableTitle,
  type OpenTitleCredit,
} from '@/modules/people/domain/repositories/person-work-event.repository.interface';
import {
  personCreditKeyOf,
  type PersonCreditKey,
} from '@/modules/people/domain/utils/person-credit-key';

import { toPersonCredit } from '../mappers/person-row.mapper';
import { insertWorkEvents } from '../queries/work-event-insert';
import {
  followedBeforeEvent,
  isReadyCatalogItem,
  personIsFollowed,
  readyCatalogTitleOf,
  withoutAnnouncedEvent,
} from '../queries/work-event.conditions';

const TITLE_LOOKUP_CHUNK_SIZE = 200;

const { mediaItems, movies, people, personCredits, personWorkEvents, shows } = schema;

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
    }));
  }

  async findFollowedOpenCreditsOutsideCatalog(personId: string): Promise<PersonCredit[]> {
    const rows = await withDbError(
      'find open person credits outside the catalog',
      this.logger,
      () =>
        this.db
          .select({ credit: personCredits })
          .from(personCredits)
          .leftJoin(
            mediaItems,
            readyCatalogTitleOf(personCredits.mediaType, personCredits.titleTmdbId),
          )
          .where(
            and(
              eq(personCredits.personId, personId),
              eq(personCredits.isBaseline, false),
              isNull(mediaItems.id),
              withoutAnnouncedEvent(this.db),
              personIsFollowed(this.db, personId),
            ),
          )
          .orderBy(asc(personCredits.id)),
      { personId },
    );
    return rows.map(({ credit }) => toPersonCredit(credit));
  }

  async findNotifiableTitles(personId: string): Promise<NotifiableTitle[]> {
    const rows = await withDbError(
      'find notifiable titles of a person',
      this.logger,
      () =>
        this.db
          .selectDistinct({
            mediaType: personWorkEvents.mediaType,
            titleTmdbId: personWorkEvents.titleTmdbId,
            mediaItemId: mediaItems.id,
          })
          .from(personWorkEvents)
          .leftJoin(
            mediaItems,
            readyCatalogTitleOf(personWorkEvents.mediaType, personWorkEvents.titleTmdbId),
          )
          .where(
            and(
              eq(personWorkEvents.personId, personId),
              isNull(personWorkEvents.notifiedAt),
              followedBeforeEvent(this.db),
            ),
          )
          .orderBy(asc(personWorkEvents.mediaType), asc(personWorkEvents.titleTmdbId)),
      { personId },
    );
    return rows.map(({ mediaType, titleTmdbId, mediaItemId }) => ({
      mediaType,
      titleTmdbId,
      inCatalog: mediaItemId !== null,
    }));
  }

  async hasNotifiableEvents(title: PersonCreditKey): Promise<boolean> {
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
              followedBeforeEvent(this.db),
            ),
          )
          .limit(1),
      { ...title },
    );
    return rows.length > 0;
  }
}
