/**
 * Public API for user-actions module.
 *
 * This is the ONLY entry point for other modules to import from user-actions.
 *
 * @example
 * // ✅ Correct
 * import { SubscriptionTriggerService, USER_SUBSCRIPTION_REPOSITORY } from '../user-actions/public';
 *
 * // ❌ Wrong - breaks module boundaries
 * import { SubscriptionTriggerService } from '../user-actions/application/subscription-trigger.service';
 */

// Services (for cross-module use)
export { SubscriptionTriggerService } from '../application/subscription-trigger.service';
export { SavedItemsService } from '../application/saved-items.service';
export { SubscriptionsService } from '../application/subscriptions.service';
export { ImportReviewNotifier } from '../application/import-review-notifier.service';
export { ModerationNotifier } from '../application/moderation-notifier.service';

// Domain constants
export { SHOW_EVENTS } from '../domain/constants/events.constants';
export { PUSH_DELIVERY_QUEUE, USER_NOTIFICATIONS_QUEUE } from '../user-actions.constants';

// Repository interfaces and tokens
export {
  type IUserSubscriptionRepository,
  USER_SUBSCRIPTION_REPOSITORY,
} from '../domain/repositories/user-subscription.repository.interface';

// Entity types
export { SAVED_ITEM_LIST } from '../domain/entities';
export { SUBSCRIPTION_TRIGGER } from '../domain/entities/user-subscription.entity';
export { ACTION_CONTEXT } from '../domain/entities/user-media-action.entity';
export {
  MOVIE_RELEASE_NOTIFICATIONS_DESCRIPTION,
  MOVIE_RELEASE_NOTIFICATIONS_PATTERN,
  MOVIE_RELEASE_NOTIFICATIONS_SCHEDULER_ID,
  PERSON_WORK_SWEEP_DESCRIPTION,
  PERSON_WORK_SWEEP_PATTERN,
  PERSON_WORK_SWEEP_SCHEDULER_ID,
  PUSH_DELIVERY_DESCRIPTION,
  PUSH_DELIVERY_PATTERN,
  PUSH_DELIVERY_SCHEDULER_ID,
} from '../user-actions.constants';
