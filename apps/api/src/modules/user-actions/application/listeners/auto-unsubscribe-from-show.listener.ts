import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { SUBSCRIPTION_CONTEXT } from '@/modules/user-actions/domain/constants/subscription.constants';
import { SUBSCRIPTION_TRIGGER } from '@/modules/user-actions/domain/entities/user-subscription.entity';
import {
  USER_MEDIA_STATE,
  UserMediaRemovedEvent,
  UserMediaStateChangedEvent,
} from '@/modules/user-media/public';

import { SubscriptionsService } from '../subscriptions.service';

type ShowUnsubscribeContext =
  typeof SUBSCRIPTION_CONTEXT.AUTO_DROPPED | typeof SUBSCRIPTION_CONTEXT.AUTO_REMOVED;

@Injectable()
export class AutoUnsubscribeFromShowListener {
  private readonly logger = new Logger(AutoUnsubscribeFromShowListener.name);

  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @OnEvent(UserMediaStateChangedEvent.eventName)
  async handle(event: UserMediaStateChangedEvent): Promise<void> {
    if (event.newState !== USER_MEDIA_STATE.DROPPED) return;
    await this.unsubscribeFromShow(
      event.userId,
      event.mediaItemId,
      SUBSCRIPTION_CONTEXT.AUTO_DROPPED,
    );
  }

  @OnEvent(UserMediaRemovedEvent.eventName)
  async onRemoved(event: UserMediaRemovedEvent): Promise<void> {
    await this.unsubscribeFromShow(
      event.userId,
      event.mediaItemId,
      SUBSCRIPTION_CONTEXT.AUTO_REMOVED,
    );
  }

  private async unsubscribeFromShow(
    userId: string,
    mediaItemId: string,
    context: ShowUnsubscribeContext,
  ): Promise<void> {
    try {
      await Promise.all([
        this.subscriptionsService.unsubscribe(
          userId,
          mediaItemId,
          SUBSCRIPTION_TRIGGER.NEW_SEASON,
          context,
        ),
        this.subscriptionsService.unsubscribe(
          userId,
          mediaItemId,
          SUBSCRIPTION_TRIGGER.NEW_EPISODE,
          context,
        ),
      ]);
      this.logger.log(`Auto-unsubscribed user=${userId} from media=${mediaItemId} (${context})`);
    } catch (error) {
      this.logger.warn(
        `Auto-unsubscribe failed: user=${userId}, media=${mediaItemId}`,
        error instanceof Error ? error.message : error,
      );
    }
  }
}
