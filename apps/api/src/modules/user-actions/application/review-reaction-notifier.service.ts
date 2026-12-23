import { Inject, Injectable, Logger } from '@nestjs/common';

import type { ReactionTarget } from '@/modules/shared/contracts';

import { toReactionNotifications } from '../domain/policies/reaction-recipient.policy';
import {
  REVIEW_REACTION_CONTEXT_PORT,
  type IReviewReactionContextPort,
} from '../domain/ports/review-reaction-context.port';
import {
  USER_NOTIFICATION_REPOSITORY,
  type IUserNotificationRepository,
} from '../domain/repositories/user-notification.repository.interface';

@Injectable()
export class ReviewReactionNotifier {
  private readonly logger = new Logger(ReviewReactionNotifier.name);

  constructor(
    @Inject(REVIEW_REACTION_CONTEXT_PORT)
    private readonly contextPort: IReviewReactionContextPort,
    @Inject(USER_NOTIFICATION_REPOSITORY)
    private readonly notificationRepo: IUserNotificationRepository,
  ) {}

  async notifyReaction(target: ReactionTarget, actorId: string): Promise<number> {
    const context = await this.contextPort.findByTarget(target);
    if (!context) {
      this.logger.debug({
        message: 'review.reaction.notify_skipped',
        reason: 'target_not_found',
        kind: target.kind,
        targetId: target.id,
      });
      return 0;
    }
    const created = await this.notificationRepo.createMany(
      toReactionNotifications(context, actorId),
    );
    this.logger.debug({
      message: 'review.reaction.notified',
      kind: target.kind,
      targetId: target.id,
      created,
    });
    return created;
  }
}
