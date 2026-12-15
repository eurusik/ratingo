import { Inject, Injectable, Logger } from '@nestjs/common';

import { type ImportReviewNotice } from '../domain/entities/user-notification.entity';
import { toImportReviewNotification } from '../domain/policies/import-review-notification.policy';
import {
  type IUserNotificationRepository,
  USER_NOTIFICATION_REPOSITORY,
} from '../domain/repositories/user-notification.repository.interface';

@Injectable()
export class ImportReviewNotifier {
  private readonly logger = new Logger(ImportReviewNotifier.name);

  constructor(
    @Inject(USER_NOTIFICATION_REPOSITORY)
    private readonly notificationRepo: IUserNotificationRepository,
  ) {}

  async notify(notice: ImportReviewNotice): Promise<boolean> {
    const notification = toImportReviewNotification(notice);
    if (!notification) return false;
    const created = await this.notificationRepo.create(notification);
    this.logger.debug({
      message: 'import.review.notified',
      userId: notice.userId,
      source: notice.source,
      missingTitles: notice.missingTitles,
      showsWithoutProgress: notice.showsWithoutProgress,
      created: created !== null,
    });
    return created !== null;
  }
}
