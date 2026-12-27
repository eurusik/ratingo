import { HttpStatus, Inject, Injectable } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { AppException, NotFoundException } from '@/common/exceptions';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { ACTION_CONTEXT, SAVED_ITEM_LIST, SavedItemsService } from '@/modules/user-actions/public';

import { VIEWING_ERRORS } from '../domain/constants/viewing-errors.constants';
import { USER_MEDIA_STATE } from '../domain/entities/user-media-state.entity';
import { type Viewing, type ViewingHistoryItem } from '../domain/entities/viewing.entity';
import { correctedViewingTimeMs } from '../domain/policies/viewing-date.policy';
import {
  type IViewingRepository,
  VIEWING_CHANGE,
  VIEWING_REPOSITORY,
  type ViewingChange,
  type ViewingHistoryFilters,
  type ViewingRef,
} from '../domain/repositories/viewing.repository.interface';

import { UserMediaService } from './user-media.service';

type RefusedChange = Exclude<ViewingChange, typeof VIEWING_CHANGE.DONE>;

const conflict = (message: string) =>
  new AppException(ErrorCode.RESOURCE_CONFLICT, message, HttpStatus.CONFLICT);

const invalidInput = (message: string) =>
  new AppException(ErrorCode.INVALID_INPUT, message, HttpStatus.BAD_REQUEST);

const REFUSALS: Record<RefusedChange, () => AppException> = {
  [VIEWING_CHANGE.NOT_A_MOVIE]: () => invalidInput(VIEWING_ERRORS.NOT_A_MOVIE),
  [VIEWING_CHANGE.NOT_WATCHED]: () => conflict(VIEWING_ERRORS.NOT_WATCHED),
  [VIEWING_CHANGE.ID_TAKEN]: () => conflict(VIEWING_ERRORS.ID_TAKEN),
  [VIEWING_CHANGE.LAST_VIEWING]: () => conflict(VIEWING_ERRORS.LAST_VIEWING),
  [VIEWING_CHANGE.NOT_FOUND]: () =>
    new NotFoundException(ErrorCode.RESOURCE_NOT_FOUND, VIEWING_ERRORS.NOT_FOUND),
};

@Injectable()
export class ViewingsService {
  constructor(
    @Inject(VIEWING_REPOSITORY)
    private readonly viewings: IViewingRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
    private readonly userMediaService: UserMediaService,
    private readonly savedItemsService: SavedItemsService,
  ) {}

  async listForTitle(userId: string, mediaItemId: string): Promise<Viewing[]> {
    return this.viewings.listForTitle(userId, mediaItemId);
  }

  async watchAgain(viewing: ViewingRef): Promise<Viewing[]> {
    const { userId, mediaItemId } = viewing;
    this.assertDone(
      await this.viewings.add({
        ...viewing,
        watchedAt: this.clock.now(),
        dateKnown: true,
        isPast: false,
      }),
    );
    await this.settleAsCompleted(userId, mediaItemId);
    for (const list of Object.values(SAVED_ITEM_LIST)) {
      await this.savedItemsService.unsaveItem(userId, mediaItemId, list, ACTION_CONTEXT.REWATCH);
    }
    return this.viewings.listForTitle(userId, mediaItemId);
  }

  async addPast(viewing: ViewingRef, chosenMs: number, dateKnown: boolean): Promise<Viewing[]> {
    const watchedAt = this.possibleTime(chosenMs);
    this.assertDone(await this.viewings.add({ ...viewing, watchedAt, dateKnown, isPast: true }));
    return this.viewings.listForTitle(viewing.userId, viewing.mediaItemId);
  }

  async changeDate(viewing: ViewingRef, chosenMs: number): Promise<Viewing[]> {
    const watchedAt = this.possibleTime(chosenMs);
    this.assertDone(await this.viewings.changeDate({ ...viewing, watchedAt }));
    return this.viewings.listForTitle(viewing.userId, viewing.mediaItemId);
  }

  async remove(viewing: ViewingRef): Promise<Viewing[]> {
    this.assertDone(await this.viewings.remove(viewing));
    return this.viewings.listForTitle(viewing.userId, viewing.mediaItemId);
  }

  async getHistory(
    userId: string,
    limit: number,
    offset: number,
    filters: ViewingHistoryFilters,
  ): Promise<{ total: number; data: ViewingHistoryItem[] }> {
    const [total, data] = await Promise.all([
      this.viewings.countHistory(userId, filters),
      this.viewings.listHistory(userId, limit, offset, filters),
    ]);
    return { total, data };
  }

  private async settleAsCompleted(userId: string, mediaItemId: string): Promise<void> {
    const entry = await this.userMediaService.getState(userId, mediaItemId);
    if (!entry || (entry.state === USER_MEDIA_STATE.COMPLETED && !entry.stateImplied)) return;
    await this.userMediaService.setState({
      userId,
      mediaItemId,
      state: USER_MEDIA_STATE.COMPLETED,
    });
  }

  private possibleTime(chosenMs: number): Date {
    const watchedAtMs = correctedViewingTimeMs(chosenMs, this.clock.now().getTime());
    if (watchedAtMs === null) throw invalidInput(VIEWING_ERRORS.IMPOSSIBLE_DATE);
    return new Date(watchedAtMs);
  }

  private assertDone(change: ViewingChange): void {
    if (change !== VIEWING_CHANGE.DONE) throw REFUSALS[change]();
  }
}
