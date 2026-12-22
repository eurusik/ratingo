import type { MediaType } from '@/common/enums/media-type.enum';

import type {
  NotificationPayload,
  NotificationTrigger,
} from '../entities/user-notification.entity';

import type { PushDevice } from './push-device.entity';

export interface PushTitle {
  id: string;
  type: MediaType;
  slug: string;
  title: string;
  englishTitle: string | null;
}

export interface PushReply {
  reviewId: string;
  replyId: string;
  content: string;
  hasSpoiler: boolean;
  actorId: string;
  actorUsername: string | null;
}

export interface PushCandidate {
  id: string;
  trigger: NotificationTrigger;
  payload: NotificationPayload | null;
  createdAt: Date;
  handledAt: Date | null;
  title: PushTitle;
  reply: PushReply | null;
}

export interface PushRecipient {
  userId: string;
  devices: PushDevice[];
  candidates: PushCandidate[];
}
