import { createHash } from 'node:crypto';

import { MS_PER_SECOND } from '@/common/constants';
import { MediaType } from '@/common/enums/media-type.enum';
import { addUtcDays } from '@/common/utils/date.util';
import {
  PUSH_BANNER,
  type PushBanner,
  type PushBannerContent,
} from '@/modules/user-actions/domain/push/push-banner';
import type { PushTitle } from '@/modules/user-actions/domain/push/push-candidate.entity';
import type { PushDevice } from '@/modules/user-actions/domain/push/push-device.entity';
import { PUSH_FRESH_DAYS } from '@/modules/user-actions/domain/push/push-plan.policy';
import type { PushMessage } from '@/modules/user-actions/domain/push/push-sender.port';

import { pushCopy } from './push-copy';

const DECLARATIVE_PUSH_VERSION = 8030;
const TOPIC_LENGTH = 32;
const NOTIFICATIONS_PATH = '/notifications';
const MEDIA_PATHS: Record<MediaType, string> = {
  [MediaType.MOVIE]: '/movies',
  [MediaType.SHOW]: '/shows',
};

function mediaPath({ type, slug }: PushTitle): string {
  return `${MEDIA_PATHS[type]}/${encodeURIComponent(slug)}`;
}

function bannerPath({ content, notificationIds }: PushBanner): string {
  switch (content.kind) {
    case PUSH_BANNER.REPLY:
    case PUSH_BANNER.THREAD: {
      const hash = new URLSearchParams({
        thread: content.reply.reviewId,
        reply: content.openReplyId,
        notification: notificationIds[0],
      });
      return `${mediaPath(content.title)}/reviews#${hash}`;
    }
    case PUSH_BANNER.RELEASE:
      return `${mediaPath(content.title)}#notification=${notificationIds.join(',')}`;
    case PUSH_BANNER.THREADS:
    case PUSH_BANNER.RELEASES:
      return NOTIFICATIONS_PATH;
  }
}

function bannerGroup(content: PushBannerContent): string {
  switch (content.kind) {
    case PUSH_BANNER.REPLY:
    case PUSH_BANNER.THREAD:
      return `thread-${content.reply.reviewId}`;
    case PUSH_BANNER.RELEASE:
      return `title-${content.title.id}`;
    case PUSH_BANNER.THREADS:
    case PUSH_BANNER.RELEASES:
      return content.kind;
  }
}

function topicOf(group: string): string {
  return createHash('sha256').update(group).digest('base64url').slice(0, TOPIC_LENGTH);
}

function ttlSeconds(newestAt: Date, now: Date): number {
  const expiresAt = addUtcDays(newestAt, PUSH_FRESH_DAYS);
  return Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / MS_PER_SECOND));
}

export function toPushMessage(
  banner: PushBanner,
  device: PushDevice,
  unreadCount: number,
  now: Date,
): PushMessage {
  const group = bannerGroup(banner.content);
  return {
    body: JSON.stringify({
      web_push: DECLARATIVE_PUSH_VERSION,
      mutable: true,
      notification: {
        ...pushCopy(banner.content, device.locale),
        navigate: device.origin + bannerPath(banner),
        lang: device.locale,
        tag: group,
        data: { unreadCount },
      },
    }),
    topic: topicOf(group),
    ttlSeconds: ttlSeconds(banner.newestAt, now),
  };
}
