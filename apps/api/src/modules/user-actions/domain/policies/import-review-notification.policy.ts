import {
  type ImportReviewNotice,
  NOTIFICATION_TRIGGER,
} from '../entities/user-notification.entity';
import { type CreateNotificationData } from '../repositories/user-notification.repository.interface';

export function hasItemsToReview(notice: ImportReviewNotice): boolean {
  return notice.missingTitles > 0 || notice.showsWithoutProgress > 0;
}

export function toImportReviewNotification(
  notice: ImportReviewNotice,
): CreateNotificationData | null {
  if (!hasItemsToReview(notice)) return null;
  return {
    userId: notice.userId,
    mediaItemId: null,
    subscriptionId: null,
    trigger: NOTIFICATION_TRIGGER.IMPORT_REVIEW,
    payload: {
      ...(notice.source === null ? {} : { importSource: notice.source }),
      missingTitles: notice.missingTitles,
      showsWithoutProgress: notice.showsWithoutProgress,
    },
  };
}
