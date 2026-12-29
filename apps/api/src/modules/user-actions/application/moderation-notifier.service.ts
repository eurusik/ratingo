import { Inject, Injectable } from '@nestjs/common';

import {
  MODERATION_EVENT,
  NOTIFICATION_TRIGGER,
} from '../domain/entities/user-notification.entity';
import {
  type IUserNotificationRepository,
  USER_NOTIFICATION_REPOSITORY,
} from '../domain/repositories/user-notification.repository.interface';

@Injectable()
export class ModerationNotifier {
  constructor(
    @Inject(USER_NOTIFICATION_REPOSITORY)
    private readonly notifications: IUserNotificationRepository,
  ) {}

  async notifyAppointed(userId: string): Promise<void> {
    await this.notifications.create({
      userId,
      mediaItemId: null,
      subscriptionId: null,
      trigger: NOTIFICATION_TRIGGER.MODERATION,
      payload: { moderationEvent: MODERATION_EVENT.APPOINTED },
    });
  }
}
