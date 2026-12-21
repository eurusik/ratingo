import { Inject, Injectable, Logger } from '@nestjs/common';

import { sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import type {
  ReplyNotificationContext,
  ReplyPosition,
} from '@/modules/user-actions/domain/entities/review-reply-notification.entity';
import type { IReviewReplyContextPort } from '@/modules/user-actions/domain/ports/review-reply-context.port';

interface ReplyContextRow extends Record<string, unknown> {
  reply_id: string;
  review_id: string;
  media_item_id: string;
  actor_id: string;
  replied_at: Date | string;
  review_author_id: string;
  answered_author_id: string | null;
  muted_user_ids: string[] | null;
  opted_out_user_ids: string[] | null;
}

function toContext(row: ReplyContextRow): ReplyNotificationContext {
  return {
    replyId: row.reply_id,
    reviewId: row.review_id,
    mediaItemId: row.media_item_id,
    actorId: row.actor_id,
    repliedAt: row.replied_at instanceof Date ? row.replied_at : new Date(row.replied_at),
    reviewAuthorId: row.review_author_id,
    answeredAuthorId: row.answered_author_id,
    mutedUserIds: row.muted_user_ids ?? [],
    optedOutUserIds: row.opted_out_user_ids ?? [],
  };
}

@Injectable()
export class ReviewReplyContextQuery implements IReviewReplyContextPort {
  private readonly logger = new Logger(ReviewReplyContextQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findByReply(replyId: string): Promise<ReplyNotificationContext | null> {
    return withDbError(
      'find reply notification context',
      this.logger,
      async () => {
        const row = firstOrUndefined(await this.select(sql`r.id = ${replyId}`, sql``, 1));
        return row ? toContext(row) : null;
      },
      { replyId },
    );
  }

  async listSince(
    since: Date,
    after: ReplyPosition | null,
    limit: number,
  ): Promise<ReplyNotificationContext[]> {
    return withDbError(
      'list reply notification contexts',
      this.logger,
      async () => {
        const afterCursor = after
          ? sql`and (date_trunc('milliseconds', r.created_at), r.id) > (${after.repliedAt.toISOString()}::timestamptz, ${after.replyId}::uuid)`
          : sql``;
        const rows = await this.select(
          sql`r.created_at >= ${since.toISOString()}::timestamptz ${afterCursor}`,
          sql`order by date_trunc('milliseconds', r.created_at), r.id`,
          limit,
        );
        return rows.map(toContext);
      },
      { since: since.toISOString(), limit },
    );
  }

  private async select(filter: SQL, order: SQL, limit: number): Promise<ReplyContextRow[]> {
    const replies = schema.reviewReplies;
    const { reviews } = schema;
    const { users } = schema;
    const mutes = schema.reviewThreadMutes;

    return Array.from(
      await this.db.execute<ReplyContextRow>(sql`
        select
          r.id as reply_id,
          r.review_id,
          rv.media_item_id,
          r.user_id as actor_id,
          r.created_at as replied_at,
          rv.user_id as review_author_id,
          answered.user_id as answered_author_id,
          (
            select array_agg(m.user_id)
            from ${mutes} m
            where m.review_id = r.review_id
              and m.user_id in (rv.user_id, answered.user_id)
          ) as muted_user_ids,
          (
            select array_agg(u.id)
            from ${users} u
            where u.id in (rv.user_id, answered.user_id)
              and u.notify_discussions = false
          ) as opted_out_user_ids
        from ${replies} r
        join ${reviews} rv on rv.id = r.review_id
        left join lateral (
          select coalesce(
            (
              select u.id
              from ${users} u
              where r.reply_to_username is not null
                and u.username = r.reply_to_username
                and (
                  u.id = rv.user_id
                  or exists (
                    select 1 from ${replies} o
                    where o.review_id = r.review_id
                      and o.user_id = u.id
                      and o.is_deleted = false
                      and o.created_at < r.created_at
                  )
                )
              limit 1
            ),
            (
              select p.user_id
              from ${replies} p
              where p.id = r.parent_reply_id and p.is_deleted = false
            )
          ) as user_id
        ) answered on true
        where r.is_deleted = false
          and rv.is_deleted = false
          and ${filter}
        ${order}
        limit ${limit}
      `),
    );
  }
}
