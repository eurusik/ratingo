import { ErrorCode } from '@/common/enums/error-code.enum';
import {
  ACTION_CONTEXT,
  SAVED_ITEM_LIST,
  type SavedItemsService,
} from '@/modules/user-actions/public';

import { type UserMediaState } from '../domain/entities/user-media-state.entity';
import {
  type IViewingRepository,
  VIEWING_CHANGE,
} from '../domain/repositories/viewing.repository.interface';

import { type UserMediaService } from './user-media.service';
import { ViewingsService } from './viewings.service';

const NOW = new Date('2026-12-27T18:00:00.000Z');
const VIEWING = { userId: 'user-1', mediaItemId: 'movie-1', viewingId: 'viewing-1' };
const LISTED = [{ id: 'viewing-1', number: 1, watchedAt: NOW, dateKnown: true }];

function setup(entry: Partial<UserMediaState> = {}) {
  const viewings: jest.Mocked<IViewingRepository> = {
    listForTitle: jest.fn().mockResolvedValue(LISTED),
    add: jest.fn().mockResolvedValue(VIEWING_CHANGE.DONE),
    changeDate: jest.fn().mockResolvedValue(VIEWING_CHANGE.DONE),
    remove: jest.fn().mockResolvedValue(VIEWING_CHANGE.DONE),
    listHistory: jest.fn().mockResolvedValue([]),
    countHistory: jest.fn().mockResolvedValue(0),
  };
  const userMedia = {
    getState: jest.fn().mockResolvedValue({ state: 'completed', stateImplied: false, ...entry }),
    setState: jest.fn(),
  };
  const savedItems = { unsaveItem: jest.fn() };
  const service = new ViewingsService(
    viewings,
    { now: () => NOW },
    userMedia as unknown as UserMediaService,
    savedItems as unknown as SavedItemsService,
  );
  return { service, viewings, userMedia, savedItems };
}

describe('ViewingsService', () => {
  describe('watching again', () => {
    it('records the viewing now and takes the movie off both saved lists', async () => {
      const { service, viewings, savedItems } = setup();

      await expect(service.watchAgain(VIEWING)).resolves.toBe(LISTED);

      expect(viewings.add).toHaveBeenCalledWith({
        ...VIEWING,
        watchedAt: NOW,
        dateKnown: true,
        isPast: false,
      });
      expect(savedItems.unsaveItem.mock.calls).toEqual(
        Object.values(SAVED_ITEM_LIST).map((list) => [
          'user-1',
          'movie-1',
          list,
          ACTION_CONTEXT.REWATCH,
        ]),
      );
    });

    it('leaves a movie that the person completed as it is', async () => {
      const { service, userMedia } = setup();

      await service.watchAgain(VIEWING);

      expect(userMedia.setState).not.toHaveBeenCalled();
    });

    it.each([
      ['only rated, so clearing the rating later keeps its viewings', { stateImplied: true }],
      ['planned but rated', { state: 'planned' as const }],
    ])('completes a movie that was %s', async (_case, entry) => {
      const { service, userMedia } = setup(entry);

      await service.watchAgain(VIEWING);

      expect(userMedia.setState).toHaveBeenCalledWith({
        userId: 'user-1',
        mediaItemId: 'movie-1',
        state: 'completed',
      });
    });

    it('keeps the saved lists when the viewing is refused', async () => {
      const { service, viewings, savedItems } = setup();
      viewings.add.mockResolvedValue(VIEWING_CHANGE.NOT_WATCHED);

      await expect(service.watchAgain(VIEWING)).rejects.toMatchObject({
        code: ErrorCode.RESOURCE_CONFLICT,
        status: 409,
      });

      expect(savedItems.unsaveItem).not.toHaveBeenCalled();
    });
  });

  describe('adding a past viewing', () => {
    it('keeps the date as given and leaves the entry and the saved lists alone', async () => {
      const { service, viewings, userMedia, savedItems } = setup({ stateImplied: true });
      const watchedAt = new Date('2025-02-14T10:00:00.000Z');

      await service.addPast(VIEWING, watchedAt.getTime(), false);

      expect(viewings.add).toHaveBeenCalledWith({
        ...VIEWING,
        watchedAt,
        dateKnown: false,
        isPast: true,
      });
      expect(userMedia.setState).not.toHaveBeenCalled();
      expect(savedItems.unsaveItem).not.toHaveBeenCalled();
    });

    it('refuses an impossible date', async () => {
      const { service, viewings } = setup();

      await expect(service.addPast(VIEWING, Number.NaN, true)).rejects.toMatchObject({
        status: 400,
      });
      expect(viewings.add).not.toHaveBeenCalled();
    });
  });

  describe('changing the date', () => {
    it('stores the chosen time', async () => {
      const { service, viewings } = setup();
      const chosen = new Date('2025-02-14T10:00:00.000Z');

      await service.changeDate(VIEWING, chosen.getTime());

      expect(viewings.changeDate).toHaveBeenCalledWith({ ...VIEWING, watchedAt: chosen });
    });

    it.each([Number.NaN, NOW.getTime() + 3 * 24 * 60 * 60 * 1000])(
      'refuses the impossible time %p',
      async (chosen) => {
        const { service, viewings } = setup();

        await expect(service.changeDate(VIEWING, chosen)).rejects.toMatchObject({
          code: ErrorCode.INVALID_INPUT,
          status: 400,
        });
        expect(viewings.changeDate).not.toHaveBeenCalled();
      },
    );
  });

  it.each([
    [VIEWING_CHANGE.NOT_A_MOVIE, 400],
    [VIEWING_CHANGE.NOT_FOUND, 404],
    [VIEWING_CHANGE.ID_TAKEN, 409],
    [VIEWING_CHANGE.LAST_VIEWING, 409],
  ])('answers %s with %i', async (change, status) => {
    const { service, viewings } = setup();
    viewings.remove.mockResolvedValue(change);

    await expect(service.remove(VIEWING)).rejects.toMatchObject({ status });
  });
});
