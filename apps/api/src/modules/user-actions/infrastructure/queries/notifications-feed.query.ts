import { Inject, Injectable } from '@nestjs/common';

import { and, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { firstOrUndefined } from '@/common/utils/array.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import type { ReactionType } from '@/modules/shared/contracts';
import type { NotificationActor } from '@/modules/user-actions/domain/policies/notification-actor.policy';
import {
  reactionTargetId,
  type ReactionNotificationGroup,
  type ReactionNotificationSource,
} from '@/modules/user-actions/domain/policies/reaction-notification-view.policy';
import type { ReplyNotificationSource } from '@/modules/user-actions/domain/policies/reply-notification-view.policy';

import {
  DISCUSSION_TRIGGERS_SQL,
  REACTION_TRIGGER_SQL,
  REPLY_TRIGGER_SQL,
} from './discussion-triggers';

export interface NotificationGroupHead {
  id: string;
  placedAt: Date;
  unread: boolean;
  actorIds: string[];
  firstUnreadReplyId: string | null;
  threadMuted: boolean;
}

export interface NotificationGroupCounts {
  total: number;
  unread: number;
  latestUnreadAt: Date | null;
}

interface GroupCountsRow extends Record<string, unknown> {
  total: number;
  unread: number;
  latest_unread_at_ms: string | null;
}

interface GroupHeadRow extends Record<string, unknown> {
  id: string;
  placed_at_ms: string;
  unread: boolean;
  unread_actor_ids: (string | null)[] | null;
  all_actor_ids: (string | null)[] | null;
  first_unread_reply_id: string | null;
  thread_muted: boolean;
}

interface TargetReaction {
  targetId: string;
  actorId: string;
  reaction: ReactionType;
}

function presentIds(ids: (string | null)[] | null): string[] {
  return (ids ?? []).filter((id): id is string => id !== null);
}

@Injectable()
export class NotificationsFeedQuery {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async pageGroups(
    userId: string,
    unread: boolean,
    limit: number,
    offset: number,
  ): Promise<NotificationGroupHead[]> {
    const rows = Array.from(
      await this.db.execute<GroupHeadRow>(sql`
        with groups as (
          select
            case
              when bool_or(is_reaction) then (array_agg(id order by created_at, id))[1]
              else (array_agg(id order by created_at desc, id desc))[1]
            end as id,
            case
              when bool_or(is_reaction) and bool_or(not is_read)
                then min(created_at) filter (where not is_read)
              else max(created_at)
            end as placed_at,
            bool_or(not is_read) as unread,
            array_agg(actor_id order by created_at desc, id desc) filter (where not is_read)
              as unread_actor_ids,
            array_agg(actor_id order by created_at desc, id desc) as all_actor_ids,
            (array_agg(reply_id order by created_at, id) filter (where not is_read))[1]
              as first_unread_reply_id,
            bool_or(thread_muted) as thread_muted
          from (${this.visible(userId)}) visible
          group by group_key
        )
        select
          id,
          floor(extract(epoch from placed_at) * 1000)::bigint as placed_at_ms,
          unread,
          unread_actor_ids,
          all_actor_ids,
          first_unread_reply_id,
          thread_muted
        from groups
        ${unread ? sql`where unread` : sql``}
        order by placed_at desc, id desc
        limit ${limit}
        offset ${offset}
      `),
    );
    return rows.map((row) => ({
      id: row.id,
      placedAt: new Date(Number(row.placed_at_ms)),
      unread: row.unread,
      actorIds: presentIds(row.unread ? row.unread_actor_ids : row.all_actor_ids),
      firstUnreadReplyId: row.first_unread_reply_id,
      threadMuted: row.thread_muted,
    }));
  }

  async countGroups(userId: string): Promise<NotificationGroupCounts> {
    const row = firstOrUndefined(
      Array.from(
        await this.db.execute<GroupCountsRow>(sql`
          select
            count(*)::int as total,
            count(*) filter (where unread)::int as unread,
            floor(extract(epoch from max(latest_unread_at)) * 1000)::bigint as latest_unread_at_ms
          from (
            select
              bool_or(not is_read) as unread,
              max(created_at) filter (where not is_read) as latest_unread_at
            from (${this.visible(userId)}) visible
            group by group_key
          ) groups
        `),
      ),
    );
    const latestUnreadAtMs = row?.latest_unread_at_ms ?? null;
    return {
      total: Number(row?.total ?? 0),
      unread: Number(row?.unread ?? 0),
      latestUnreadAt: latestUnreadAtMs === null ? null : new Date(Number(latestUnreadAtMs)),
    };
  }

  async replySources(replyIds: string[]): Promise<Map<string, ReplyNotificationSource>> {
    if (replyIds.length === 0) return new Map();
    const rows = await this.db
      .select({
        replyId: schema.reviewReplies.id,
        reviewId: schema.reviewReplies.reviewId,
        content: schema.reviewReplies.content,
        hasSpoiler: schema.reviewReplies.hasSpoiler,
        reviewAuthorId: schema.reviews.userId,
        actorId: schema.users.id,
        actorUsername: schema.users.username,
        actorAvatarUrl: schema.users.avatarUrl,
        actorIsProfilePublic: schema.users.isProfilePublic,
      })
      .from(schema.reviewReplies)
      .innerJoin(schema.reviews, eq(schema.reviews.id, schema.reviewReplies.reviewId))
      .innerJoin(schema.users, eq(schema.users.id, schema.reviewReplies.userId))
      .where(inArray(schema.reviewReplies.id, replyIds));

    return new Map(
      rows.map((row) => [
        row.replyId,
        {
          replyId: row.replyId,
          reviewId: row.reviewId,
          content: row.content,
          hasSpoiler: row.hasSpoiler,
          reviewAuthorId: row.reviewAuthorId,
          actor: {
            id: row.actorId,
            username: row.actorUsername,
            avatarUrl: row.actorAvatarUrl,
            isProfilePublic: row.actorIsProfilePublic ?? false,
          },
        },
      ]),
    );
  }

  async reactionSources(
    groups: ReactionNotificationGroup[],
  ): Promise<Map<string, ReactionNotificationSource>> {
    if (groups.length === 0) return new Map();
    const actorIds = [...new Set(groups.flatMap((group) => group.actorIds))];
    const reviewIds = groups.filter((group) => !group.replyId).map((group) => group.reviewId);
    const replyIds = groups.flatMap((group) => (group.replyId ? [group.replyId] : []));

    const [actors, contents, onReviews, onReplies] = await Promise.all([
      this.actorsById(actorIds),
      this.replyContents(replyIds),
      this.reactionsOnReviews(reviewIds, actorIds),
      this.reactionsOnReplies(replyIds, actorIds),
    ]);

    const reactions = [...onReviews, ...onReplies];
    return new Map(
      groups.flatMap((group) => {
        const targetId = reactionTargetId(group);
        const actor = actors.get(group.actorIds[0] ?? '');
        const ofGroup = reactions.filter(
          (row) => row.targetId === targetId && group.actorIds.includes(row.actorId),
        );
        if (!actor || ofGroup.length === 0) return [];
        const source: ReactionNotificationSource = {
          actor,
          reactions: ofGroup.map((row) => row.reaction),
          replyContent: contents.get(targetId) ?? null,
        };
        return [[targetId, source]];
      }),
    );
  }

  private async actorsById(ids: string[]): Promise<Map<string, NotificationActor>> {
    const { users } = schema;
    const rows = await this.db
      .select({
        id: users.id,
        username: users.username,
        avatarUrl: users.avatarUrl,
        isProfilePublic: users.isProfilePublic,
      })
      .from(users)
      .where(inArray(users.id, ids));
    return new Map(
      rows.map((row) => [row.id, { ...row, isProfilePublic: row.isProfilePublic ?? false }]),
    );
  }

  private async replyContents(ids: string[]): Promise<Map<string, string>> {
    const { reviewReplies } = schema;
    const rows = await this.db
      .select({ id: reviewReplies.id, content: reviewReplies.content })
      .from(reviewReplies)
      .where(inArray(reviewReplies.id, ids));
    return new Map(rows.map((row) => [row.id, row.content]));
  }

  private async reactionsOnReviews(ids: string[], actorIds: string[]): Promise<TargetReaction[]> {
    const { reviewId: targetId, userId: actorId, reaction } = schema.reviewReactions;
    return this.db
      .select({ targetId, actorId, reaction })
      .from(schema.reviewReactions)
      .where(and(inArray(targetId, ids), inArray(actorId, actorIds)));
  }

  private async reactionsOnReplies(ids: string[], actorIds: string[]): Promise<TargetReaction[]> {
    const { replyId: targetId, userId: actorId, reaction } = schema.reviewReplyReactions;
    return this.db
      .select({ targetId, actorId, reaction })
      .from(schema.reviewReplyReactions)
      .where(and(inArray(targetId, ids), inArray(actorId, actorIds)));
  }

  private visible(userId: string): SQL {
    const n = schema.userNotifications;
    return sql`
      select
        n.id,
        n.created_at,
        n.is_read,
        n.trigger::text = ${REACTION_TRIGGER_SQL} as is_reaction,
        rr.id as reply_id,
        case
          when n.trigger::text = ${REACTION_TRIGGER_SQL} then (n.payload->>'actorId')::uuid
          else rr.user_id
        end as actor_id,
        case n.trigger::text
          when ${REPLY_TRIGGER_SQL} then 'thread:' || (n.payload->>'reviewId')
          when ${REACTION_TRIGGER_SQL}
            then 'reaction:' || coalesce(n.payload->>'replyId', n.payload->>'reviewId')
          else n.id::text
        end as group_key,
        exists (
          select 1 from ${schema.reviewThreadMutes} m
          where m.user_id = n.user_id and m.review_id = rv.id
        ) as thread_muted
      from ${n} n
      left join ${schema.mediaItems} mi on mi.id = n.media_item_id
      left join ${schema.reviewReplies} rr on rr.id = case
        when n.trigger::text in (${DISCUSSION_TRIGGERS_SQL}) then (n.payload->>'replyId')::uuid
      end
      left join ${schema.reviews} rv on rv.id = case
        when n.trigger::text in (${DISCUSSION_TRIGGERS_SQL}) then (n.payload->>'reviewId')::uuid
      end
      where n.user_id = ${userId}
        and mi.deleted_at is null
        and case n.trigger::text
          when ${REPLY_TRIGGER_SQL} then rr.is_deleted = false and rv.is_deleted = false
          when ${REACTION_TRIGGER_SQL} then rv.is_deleted = false and ${this.reactionIsLive()}
          else true
        end
    `;
  }

  private reactionIsLive(): SQL {
    return sql`case
      when n.payload->>'replyId' is null then exists (
        select 1 from ${schema.reviewReactions} live
        where live.review_id = rv.id and live.user_id = (n.payload->>'actorId')::uuid
      )
      else rr.is_deleted = false and exists (
        select 1 from ${schema.reviewReplyReactions} live
        where live.reply_id = rr.id and live.user_id = (n.payload->>'actorId')::uuid
      )
    end`;
  }
}
