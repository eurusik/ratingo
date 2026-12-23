import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse, ApiParam } from '@nestjs/swagger';

import { CurrentUser } from '@/modules/auth/public';
import { JwtAuthGuard } from '@/modules/auth/public';
import { NotificationsService } from '@/modules/user-actions/application/notifications.service';
import { PushDevicesService } from '@/modules/user-actions/application/push/push-devices.service';
import {
  type NotificationPayload,
  type NotificationPeople,
} from '@/modules/user-actions/domain/entities/user-notification.entity';
import type { ReactionNotificationView } from '@/modules/user-actions/domain/policies/reaction-notification-view.policy';
import type { ReplyNotificationView } from '@/modules/user-actions/domain/policies/reply-notification-view.policy';

import {
  NotificationListQueryDto,
  NotificationListResponseDto,
  type NotificationItemDto,
  UnreadCountResponseDto,
  MarkReadResponseDto,
  NotificationPayloadDto,
  NotificationReactionDto,
  NotificationReplyDto,
} from '../dto/notifications.dto';

const ANONYMOUS_ACTOR_LABEL = 'Анонім';

function toReplyFields(reply: ReplyNotificationView | undefined): { reply?: NotificationReplyDto } {
  if (!reply) return {};
  return {
    reply: {
      ...reply,
      actor: { ...reply.actor, username: reply.actor.username ?? ANONYMOUS_ACTOR_LABEL },
    },
  };
}

function toReactionFields(reaction: ReactionNotificationView | undefined): {
  reaction?: NotificationReactionDto;
} {
  if (!reaction) return {};
  return {
    reaction: {
      ...reaction,
      actor: { ...reaction.actor, username: reaction.actor.username ?? ANONYMOUS_ACTOR_LABEL },
    },
  };
}

function toPublicPayload(payload: NotificationPayload | null): NotificationPayloadDto | null {
  if (!payload) return null;
  const { actorId: _actorId, ...publicPayload } = payload;
  return publicPayload;
}

function toFollowedPeopleFields(
  followedPeople: NotificationPeople | undefined,
): Pick<NotificationItemDto, 'people' | 'peopleCount'> {
  if (!followedPeople) return {};
  return { people: followedPeople.people, peopleCount: followedPeople.total };
}

/**
 * Controller for user notifications.
 */
@ApiTags('Me: Notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('me/notifications')
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly pushDevices: PushDevicesService,
  ) {}

  /**
   * Lists notifications for the current user.
   */
  @Get()
  @ApiOperation({ summary: 'List notifications (auth: Bearer)' })
  @ApiOkResponse({ type: NotificationListResponseDto })
  async list(
    @CurrentUser() user: { id: string },
    @Query() query: NotificationListQueryDto,
  ): Promise<NotificationListResponseDto> {
    const result = await this.notificationsService.listWithMedia(
      user.id,
      query.limit,
      query.offset,
      query.unread,
    );
    return {
      data: result.data.map((n) => ({
        id: n.id,
        trigger: n.trigger,
        payload: toPublicPayload(n.payload),
        isRead: n.isRead,
        createdAt: n.createdAt.toISOString(),
        mediaSummary: n.mediaSummary,
        ...toFollowedPeopleFields(n.followedPeople),
        ...toReplyFields(n.reply),
        ...toReactionFields(n.reaction),
      })),
      unreadCount: result.unreadCount,
      latestUnreadAt: result.latestUnreadAt?.toISOString() ?? null,
      total: result.total,
      hasMore: result.hasMore,
    };
  }

  /**
   * Gets unread notification count.
   */
  @Get('unread-count')
  @ApiOperation({ summary: 'Get unread notification count (auth: Bearer)' })
  @ApiOkResponse({ type: UnreadCountResponseDto })
  async getUnreadCount(@CurrentUser() user: { id: string }): Promise<UnreadCountResponseDto> {
    const [{ unreadCount, latestUnreadAt }] = await Promise.all([
      this.notificationsService.getUnreadSummary(user.id),
      this.pushDevices.markActive(user.id),
    ]);
    return { unreadCount, latestUnreadAt: latestUnreadAt?.toISOString() ?? null };
  }

  /**
   * Marks a notification as read.
   */
  @Post(':notificationId/read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark notification as read (auth: Bearer)' })
  @ApiParam({ name: 'notificationId', type: String })
  @ApiOkResponse({ type: MarkReadResponseDto })
  async markAsRead(
    @CurrentUser() user: { id: string },
    @Param('notificationId', ParseUUIDPipe) notificationId: string,
  ): Promise<MarkReadResponseDto> {
    const success = await this.notificationsService.markAsRead(notificationId, user.id);
    return { success };
  }

  /**
   * Marks all notifications as read.
   */
  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark all notifications as read (auth: Bearer)' })
  @ApiOkResponse({ type: MarkReadResponseDto })
  async markAllAsRead(@CurrentUser() user: { id: string }): Promise<MarkReadResponseDto> {
    const count = await this.notificationsService.markAllAsRead(user.id);
    return { success: true, count };
  }
}
