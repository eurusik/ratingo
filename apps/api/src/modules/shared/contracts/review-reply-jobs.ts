export const NOTIFY_REVIEW_REPLY_JOB = 'notify-review-reply';

export const BACKFILL_REVIEW_REPLY_NOTIFICATIONS_JOB = 'backfill-review-reply-notifications';

export const REVIEW_REPLY_BACKFILL_DEFAULTS = {
  sinceDays: 30,
  unreadDays: 7,
} as const;

export interface NotifyReviewReplyJobData {
  replyId: string;
}

export interface BackfillReviewReplyNotificationsJobData {
  sinceDays: number;
  unreadDays: number;
}

export function buildNotifyReviewReplyJobId(replyId: string): string {
  return `review-reply_${replyId}`;
}
