import { Inject, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';

import { errorMessage } from '@/common/utils/error.utils';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { SHOW_EVENTS } from '@/modules/user-actions/public';
import {
  FINISHED_SHOW_STATES,
  type FinishedShowState,
  type UserMediaState,
} from '@/modules/user-media/domain/entities/user-media-state.entity';
import { UserMediaStateChangedEvent } from '@/modules/user-media/domain/events/user-media-state-changed.event';
import {
  USER_MEDIA_STATE_REPOSITORY,
  type IUserMediaStateRepository,
} from '@/modules/user-media/domain/repositories/user-media-state.repository.interface';

@Injectable()
export class NewEpisodeTransitionListener {
  private readonly logger = new Logger(NewEpisodeTransitionListener.name);

  constructor(
    @Inject(USER_MEDIA_STATE_REPOSITORY)
    private readonly repo: IUserMediaStateRepository,
    private readonly eventEmitter: EventEmitter2,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  @OnEvent(SHOW_EVENTS.NEW_EPISODE)
  async handle({ mediaItemId }: { mediaItemId: string }): Promise<void> {
    for (const finishedState of FINISHED_SHOW_STATES) {
      const moved = await this.returnToWatching(mediaItemId, finishedState);
      if (moved.length === 0) continue;

      this.logger.log({
        message: 'user_media.returned_to_watching',
        mediaItemId,
        previousState: finishedState,
        viewers: moved.length,
      });
      for (const { userId, state } of moved) {
        this.eventEmitter.emit(
          UserMediaStateChangedEvent.eventName,
          new UserMediaStateChangedEvent(userId, mediaItemId, state, finishedState),
        );
      }
    }
  }

  private async returnToWatching(
    mediaItemId: string,
    finishedState: FinishedShowState,
  ): Promise<UserMediaState[]> {
    try {
      return await this.repo.bulkReturnToWatchingOnNewEpisode(
        mediaItemId,
        finishedState,
        this.clock.now(),
      );
    } catch (error) {
      this.logger.warn({
        message: 'user_media.return_to_watching_failed',
        mediaItemId,
        previousState: finishedState,
        error_message: errorMessage(error),
      });
      return [];
    }
  }
}
