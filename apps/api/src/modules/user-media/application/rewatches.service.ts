import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { AppException, NotFoundException } from '@/common/exceptions';
import { errorMessage } from '@/common/utils/error.utils';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { ACTION_CONTEXT, SAVED_ITEM_LIST, SavedItemsService } from '@/modules/user-actions/public';

import { REWATCH_ERRORS } from '../domain/constants/rewatch-errors.constants';
import { type ActiveRewatch, type RewatchProgress } from '../domain/entities/rewatch.entity';
import { UserMediaStateChangedEvent } from '../domain/events/user-media-state-changed.event';
import {
  type EpisodeMarks,
  type EpisodeMarksOutcome,
  type IRewatchRepository,
  REWATCH_CHANGE,
  REWATCH_REPOSITORY,
  type RewatchChange,
  type RewatchOutcome,
  type StateTransition,
} from '../domain/repositories/rewatch.repository.interface';
import { type ViewingRef } from '../domain/repositories/viewing.repository.interface';

type RefusedChange = Exclude<RewatchChange, typeof REWATCH_CHANGE.DONE>;

const conflict = (message: string) =>
  new AppException(ErrorCode.RESOURCE_CONFLICT, message, HttpStatus.CONFLICT);

const REFUSALS: Record<RefusedChange, () => AppException> = {
  [REWATCH_CHANGE.NOT_A_SHOW]: () =>
    new AppException(ErrorCode.INVALID_INPUT, REWATCH_ERRORS.NOT_A_SHOW, HttpStatus.BAD_REQUEST),
  [REWATCH_CHANGE.NOT_WATCHED]: () => conflict(REWATCH_ERRORS.NOT_WATCHED),
  [REWATCH_CHANGE.NO_EPISODES]: () => conflict(REWATCH_ERRORS.NO_EPISODES),
  [REWATCH_CHANGE.ANOTHER_ACTIVE]: () => conflict(REWATCH_ERRORS.ANOTHER_ACTIVE),
  [REWATCH_CHANGE.ID_TAKEN]: () => conflict(REWATCH_ERRORS.ID_TAKEN),
  [REWATCH_CHANGE.NOT_FOUND]: () =>
    new NotFoundException(ErrorCode.RESOURCE_NOT_FOUND, REWATCH_ERRORS.NOT_FOUND),
};

@Injectable()
export class RewatchesService {
  private readonly logger = new Logger(RewatchesService.name);

  constructor(
    @Inject(REWATCH_REPOSITORY)
    private readonly rewatches: IRewatchRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
    private readonly savedItemsService: SavedItemsService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async start(rewatch: ViewingRef): Promise<void> {
    await this.settle(rewatch, await this.rewatches.start(rewatch, this.clock.now()));
    for (const list of Object.values(SAVED_ITEM_LIST)) {
      await this.savedItemsService.unsaveItem(
        rewatch.userId,
        rewatch.mediaItemId,
        list,
        ACTION_CONTEXT.REWATCH,
      );
    }
  }

  async stop(rewatch: ViewingRef): Promise<void> {
    await this.settle(rewatch, await this.rewatches.stop(rewatch, this.clock.now()));
  }

  async cancel(rewatch: ViewingRef): Promise<void> {
    await this.settle(rewatch, await this.rewatches.cancel(rewatch, this.clock.now()));
  }

  async markWatched(marks: EpisodeMarks): Promise<string[]> {
    return this.settleMarks(marks, await this.rewatches.markWatched(marks, this.clock.now()));
  }

  async markUnwatched(marks: EpisodeMarks): Promise<string[]> {
    return this.settleMarks(marks, await this.rewatches.markUnwatched(marks));
  }

  async isActive(userId: string, mediaItemId: string): Promise<boolean> {
    return (await this.rewatches.findActive(userId, [mediaItemId])).size > 0;
  }

  async findActive(
    userId: string,
    mediaItemIds: readonly string[],
  ): Promise<Map<string, ActiveRewatch>> {
    return this.rewatches.findActive(userId, mediaItemIds);
  }

  async findProgress(userId: string, showId: string): Promise<RewatchProgress | null> {
    return this.rewatches.findProgress(userId, showId, this.clock.now());
  }

  private async settle(rewatch: ViewingRef, { change, transition }: RewatchOutcome): Promise<void> {
    if (change !== REWATCH_CHANGE.DONE) throw REFUSALS[change]();
    await this.announce(rewatch, transition);
  }

  private async settleMarks(
    marks: EpisodeMarks,
    { firstWatchEpisodeIds, transition }: EpisodeMarksOutcome,
  ): Promise<string[]> {
    await this.announce(marks, transition);
    return firstWatchEpisodeIds;
  }

  private async announce(
    { userId, mediaItemId }: Pick<ViewingRef, 'userId' | 'mediaItemId'>,
    transition: StateTransition | null,
  ): Promise<void> {
    if (!transition) return;
    try {
      await this.eventEmitter.emitAsync(
        UserMediaStateChangedEvent.eventName,
        new UserMediaStateChangedEvent(
          userId,
          mediaItemId,
          transition.current,
          transition.previous,
        ),
      );
    } catch (error) {
      this.logger.warn(
        `Failed to emit state changed event: user=${userId}, media=${mediaItemId}: ${errorMessage(error)}`,
      );
    }
  }
}
