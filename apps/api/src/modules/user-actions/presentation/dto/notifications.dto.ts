import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { IsBoolean, IsOptional } from 'class-validator';

import { ImageDto } from '@/common/dtos/image.dto';
import { OffsetPaginationQueryDto } from '@/common/dtos/pagination.dto';
import { TransformRawQueryBoolean } from '@/common/dtos/raw-boolean-query.transform';
import { REACTION_TYPE_VALUES, type ReactionType } from '@/modules/shared/contracts';
import {
  NOTIFICATION_PERSON_GROUP_ORDER,
  type NotificationPersonGroup,
} from '@/modules/user-actions/domain/constants/person-work-notification.constants';
import {
  MODERATION_EVENT,
  type ModerationEvent,
} from '@/modules/user-actions/domain/entities/user-notification.entity';
import { NOTIFICATION_REACTIONS_LIMIT } from '@/modules/user-actions/domain/policies/reaction-notification-view.policy';
import {
  REPLY_NOTIFICATION_REASON,
  type ReplyNotificationReason,
} from '@/modules/user-actions/domain/policies/reply-notification-view.policy';

/**
 * Query parameters for notification list endpoint.
 */
export class NotificationListQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({ description: 'Filter by unread only' })
  @IsOptional()
  @IsBoolean()
  @TransformRawQueryBoolean()
  unread?: boolean;
}

/**
 * Media summary in notification response.
 */
export class NotificationMediaSummaryDto {
  @ApiProperty({ example: 'uuid-123' })
  id: string;

  @ApiProperty({ example: 'show', enum: ['movie', 'show'] })
  type: string;

  @ApiProperty({ example: 'Breaking Bad' })
  title: string;

  @ApiProperty({ example: 'breaking-bad' })
  slug: string;

  @ApiProperty({ type: ImageDto, nullable: true })
  poster: ImageDto | null;
}

/**
 * Notification payload.
 */
export class NotificationPayloadDto {
  @ApiProperty({ example: 3, required: false })
  seasonNumber?: number;

  @ApiProperty({ example: 'S3E1', required: false })
  episodeKey?: string;

  @ApiProperty({ example: '2025-01-15', required: false })
  airDate?: string;

  @ApiProperty({ example: 'digital', enum: ['theatrical', 'digital'], required: false })
  releaseKind?: 'theatrical' | 'digital';

  @ApiProperty({ example: 'US', type: String, nullable: true, required: false })
  releaseCountry?: string | null;

  @ApiProperty({ example: 'announced', enum: ['announced'], required: false })
  workKind?: 'announced';

  @ApiProperty({ example: 'kinorium', required: false })
  importSource?: string;

  @ApiProperty({ example: 37, required: false })
  missingTitles?: number;

  @ApiProperty({ example: 12, required: false })
  showsWithoutProgress?: number;

  @ApiProperty({ example: 'uuid-review', required: false })
  reviewId?: string;

  @ApiProperty({ example: 'uuid-reply', required: false })
  replyId?: string;

  @ApiProperty({
    enum: Object.values(MODERATION_EVENT),
    required: false,
    description: 'Only for moderation: appointed when the person became a moderator',
  })
  moderationEvent?: ModerationEvent;
}

export class NotificationActorDto {
  @ApiProperty({ example: 'andrii', description: 'Анонім for a private profile' })
  username: string;

  @ApiProperty({ type: String, nullable: true })
  avatarUrl: string | null;

  @ApiProperty({ example: false })
  anonymous: boolean;
}

export class NotificationReplyDto {
  @ApiProperty({ example: 'uuid-review' })
  reviewId: string;

  @ApiProperty({ example: 'uuid-reply', description: 'The latest reply in the group' })
  replyId: string;

  @ApiProperty({
    enum: Object.values(REPLY_NOTIFICATION_REASON),
    example: REPLY_NOTIFICATION_REASON.YOUR_REVIEW,
    description:
      'your_review: a reply to your review; your_reply: someone answered you in a thread',
  })
  reason: ReplyNotificationReason;

  @ApiProperty({ type: NotificationActorDto })
  actor: NotificationActorDto;

  @ApiProperty({
    type: Number,
    example: 2,
    description:
      'Other people who replied: in the unread replies while the thread is unread, else in the whole thread',
  })
  othersCount: number;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Up to 140 characters; null when the reply has a spoiler',
  })
  excerpt: string | null;

  @ApiProperty({ example: false })
  hasSpoiler: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The oldest unread reply of the thread, to open it there; null when all read',
  })
  firstUnreadReplyId: string | null;

  @ApiProperty({
    example: false,
    description: 'The viewer muted this thread; the row stays, new replies create nothing',
  })
  threadMuted: boolean;
}

export class NotificationReactionDto {
  @ApiProperty({ example: 'uuid-review' })
  reviewId: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Your reply that got the reaction; null when it is your review',
  })
  replyId: string | null;

  @ApiProperty({ type: NotificationActorDto, description: 'The newest person' })
  actor: NotificationActorDto;

  @ApiProperty({
    type: Number,
    example: 2,
    description: 'Other people who reacted: only the new ones while unread, else everyone',
  })
  othersCount: number;

  @ApiProperty({
    enum: REACTION_TYPE_VALUES,
    isArray: true,
    maxItems: NOTIFICATION_REACTIONS_LIMIT,
    example: ['heart', 'fire'],
    description: 'The most popular reactions of these people, the most popular first',
  })
  reactions: ReactionType[];

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The start of your own reply, up to 140 characters; null for a review',
  })
  excerpt: string | null;

  @ApiProperty({
    example: false,
    description: 'The viewer muted this thread; the row stays, new reactions create nothing',
  })
  threadMuted: boolean;
}

export class NotificationPersonDto {
  @ApiProperty({ example: 17419 })
  tmdbId: number;

  @ApiProperty({ example: 'Bryan Cranston' })
  name: string;

  @ApiProperty({ example: 'bryan-cranston' })
  slug: string;

  @ApiProperty({ type: ImageDto, nullable: true })
  profile: ImageDto | null;

  @ApiProperty({
    enum: NOTIFICATION_PERSON_GROUP_ORDER,
    enumName: 'NotificationPersonGroup',
    isArray: true,
    example: ['acting'],
    description:
      'Credit groups this person has on the title, limited to the roles the user follows them for. Can be empty: the event stored no credit groups (the column is nullable) or none of them is a role the user follows, so show the person without a role label',
  })
  groups: NotificationPersonGroup[];
}

/**
 * Single notification in list response.
 */
export class NotificationItemDto {
  @ApiProperty({ example: 'uuid-123' })
  id: string;

  @ApiProperty({
    example: 'new_season',
    enum: [
      'release',
      'new_season',
      'new_episode',
      'on_streaming',
      'status_changed',
      'premiere',
      'person_new_work',
      'import_review',
      'review_reply',
      'review_reaction',
      'moderation',
    ],
  })
  trigger: string;

  @ApiProperty({ type: NotificationPayloadDto, nullable: true })
  payload: NotificationPayloadDto | null;

  @ApiProperty({ example: false })
  isRead: boolean;

  @ApiProperty({ example: '2025-01-15T10:30:00.000Z' })
  createdAt: string;

  @ApiProperty({
    type: NotificationMediaSummaryDto,
    nullable: true,
    description: 'Null for import_review and moderation, which are not about a title',
  })
  mediaSummary: NotificationMediaSummaryDto | null;

  @ApiPropertyOptional({
    type: [NotificationPersonDto],
    description: 'Only for person_new_work: up to 3 followed people in this title',
  })
  people?: NotificationPersonDto[];

  @ApiPropertyOptional({
    example: 2,
    description: 'Only for person_new_work: how many followed people are in this title',
  })
  peopleCount?: number;

  @ApiPropertyOptional({
    type: NotificationReplyDto,
    description:
      'Only for review_reply: who replied, why you are notified and a spoiler-safe excerpt. Every thread comes as one item, unread when any of its replies is unread',
  })
  reply?: NotificationReplyDto;

  @ApiPropertyOptional({
    type: NotificationReactionDto,
    description:
      'Only for review_reaction: who reacted to your review or reply and how. One item per review or reply; createdAt does not move while the item is unread',
  })
  reaction?: NotificationReactionDto;
}

/**
 * Response for notification list endpoint.
 */
export class NotificationListResponseDto {
  @ApiProperty({ type: [NotificationItemDto] })
  data: NotificationItemDto[];

  @ApiProperty({ example: 5 })
  unreadCount: number;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description:
      'When the newest unread notification was created, on any page. Can be later than every createdAt, because an unread review_reaction item keeps its first time; null when everything is read',
  })
  latestUnreadAt: string | null;

  @ApiProperty({ example: 42 })
  total: number;

  @ApiProperty({ example: true })
  hasMore: boolean;
}

/**
 * Response for unread count endpoint.
 */
export class UnreadCountResponseDto {
  @ApiProperty({ example: 5 })
  unreadCount: number;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description:
      'When the newest unread notification was created. Moves forward on every new reply, even in a thread that is already counted as unread; null when everything is read',
  })
  latestUnreadAt: string | null;
}

/**
 * Response for mark as read endpoints.
 */
export class MarkReadResponseDto {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty({ example: 3, required: false })
  count?: number;
}
