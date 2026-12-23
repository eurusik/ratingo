import {
  BACKFILL_REVIEW_REPLY_NOTIFICATIONS_JOB,
  NOTIFY_PERSON_WORK_JOB,
  NOTIFY_REVIEW_REACTION_JOB,
  NOTIFY_REVIEW_REPLY_JOB,
} from '@/modules/shared/contracts';

export { USER_NOTIFICATIONS_QUEUE } from '@/modules/shared/contracts';

export const USER_NOTIFICATIONS_JOB = {
  NOTIFY_MOVIE_RELEASES: 'notify-movie-releases',
  NOTIFY_PERSON_WORK: NOTIFY_PERSON_WORK_JOB,
  SWEEP_PERSON_WORK: 'sweep-person-work',
  NOTIFY_REVIEW_REPLY: NOTIFY_REVIEW_REPLY_JOB,
  NOTIFY_REVIEW_REACTION: NOTIFY_REVIEW_REACTION_JOB,
  BACKFILL_REVIEW_REPLY_NOTIFICATIONS: BACKFILL_REVIEW_REPLY_NOTIFICATIONS_JOB,
} as const;

export const PERSON_WORK_SWEEP_SCHEDULER_ID = 'person-work-notifications-sweep';

export const PERSON_WORK_SWEEP_PATTERN = '17 * * * *';

export const PERSON_WORK_SWEEP_DESCRIPTION =
  'Notifies followers of new projects by people they follow.';

export const PUSH_DELIVERY_QUEUE = 'push-delivery';

export const PUSH_DELIVERY_JOB = 'deliver-push';

export const PUSH_DELIVERY_JOB_OPTIONS = {
  attempts: 1,
  removeOnComplete: true,
  removeOnFail: { age: 7 * 24 * 3600, count: 50 },
} as const;

export const PUSH_DELIVERY_SCHEDULER_ID = 'push-delivery';

export const PUSH_DELIVERY_PATTERN = '* * * * *';

export const PUSH_DELIVERY_DESCRIPTION =
  'Sends unread notifications as web push; needs VAPID keys.';

export const MOVIE_RELEASE_NOTIFICATIONS_SCHEDULER_ID = 'movie-release-notifications';

export const MOVIE_RELEASE_NOTIFICATIONS_PATTERN = '0 6 * * *';

export const MOVIE_RELEASE_NOTIFICATIONS_DESCRIPTION =
  'Notifies users that a movie they want to watch has been released.';

export const USER_NOTIFICATIONS_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential' as const, delay: 60_000 },
  removeOnComplete: { age: 7 * 24 * 3600, count: 50 },
  removeOnFail: { age: 30 * 24 * 3600, count: 50 },
} as const;
