import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { type NotificationPeople } from '@/modules/user-actions/domain/entities/user-notification.entity';
import {
  type FollowedPersonRow,
  toNotificationPeopleByTitle,
} from '@/modules/user-actions/infrastructure/mappers/notification-people.mapper';

import {
  announcedEventOfTitle,
  followerOfEvent,
  followWantsEventGroups,
  servedPersonOfEvent,
} from './person-work-follow.conditions';

const events = schema.personWorkEvents;
const follows = schema.userPersonFollows;
const titles = schema.mediaItems;

const popularityRankInTitle = sql<number>`(row_number() over (partition by ${titles.id} order by ${schema.people.popularity} desc nulls last, ${schema.people.tmdbId}))::int`;
const followedPeopleInTitle = sql<number>`(count(*) over (partition by ${titles.id}))::int`;

@Injectable()
export class FollowedPeopleInTitlesQuery {
  private readonly logger = new Logger(FollowedPeopleInTitlesQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async execute(
    userId: string,
    mediaItemIds: string[],
    limit: number,
  ): Promise<Map<string, NotificationPeople>> {
    if (mediaItemIds.length === 0) return new Map();
    return withDbError(
      'find followed people in titles',
      this.logger,
      async () => toNotificationPeopleByTitle(await this.selectRows(userId, mediaItemIds, limit)),
      { userId, titles: mediaItemIds.length },
    );
  }

  private selectRows(
    userId: string,
    mediaItemIds: string[],
    limit: number,
  ): Promise<FollowedPersonRow[]> {
    const ranked = this.db
      .select({
        mediaItemId: titles.id,
        tmdbId: schema.people.tmdbId,
        name: schema.people.name,
        profilePath: schema.people.profilePath,
        creditGroups: events.creditGroups,
        notifyGroups: follows.notifyGroups,
        rank: popularityRankInTitle.as('rank'),
        total: followedPeopleInTitle.as('total'),
      })
      .from(titles)
      .innerJoin(events, announcedEventOfTitle(titles.type, titles.tmdbId))
      .innerJoin(schema.people, servedPersonOfEvent())
      .innerJoin(follows, and(followerOfEvent(), eq(follows.userId, userId)))
      .where(and(inArray(titles.id, mediaItemIds), followWantsEventGroups()))
      .as('ranked');

    return this.db
      .select()
      .from(ranked)
      .where(lte(ranked.rank, limit))
      .orderBy(asc(ranked.mediaItemId), asc(ranked.rank));
  }
}
