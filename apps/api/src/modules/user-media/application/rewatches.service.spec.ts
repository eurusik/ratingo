import { type EventEmitter2 } from '@nestjs/event-emitter';

import { ErrorCode } from '@/common/enums/error-code.enum';
import {
  ACTION_CONTEXT,
  SAVED_ITEM_LIST,
  type SavedItemsService,
} from '@/modules/user-actions/public';

import { UserMediaStateChangedEvent } from '../domain/events/user-media-state-changed.event';
import {
  type IRewatchRepository,
  REWATCH_CHANGE,
  type RewatchOutcome,
} from '../domain/repositories/rewatch.repository.interface';

import { RewatchesService } from './rewatches.service';

const NOW = new Date('2026-12-27T18:00:00.000Z');
const REWATCH = { userId: 'user-1', mediaItemId: 'show-1', viewingId: 'viewing-1' };
const MARKS = { userId: 'user-1', mediaItemId: 'show-1', episodeIds: ['old', 'new'] };
const STARTED: RewatchOutcome = {
  change: REWATCH_CHANGE.DONE,
  transition: { previous: 'completed', current: 'watching' },
};

function setup(outcome: RewatchOutcome = STARTED) {
  const rewatches: jest.Mocked<IRewatchRepository> = {
    findActive: jest.fn().mockResolvedValue(new Map()),
    findProgress: jest.fn().mockResolvedValue(null),
    start: jest.fn().mockResolvedValue(outcome),
    stop: jest.fn().mockResolvedValue(outcome),
    cancel: jest.fn().mockResolvedValue(outcome),
    markWatched: jest.fn().mockResolvedValue({
      firstWatchEpisodeIds: ['new'],
      transition: { previous: 'watching', current: 'completed' },
    }),
    markUnwatched: jest.fn().mockResolvedValue({ firstWatchEpisodeIds: [], transition: null }),
  };
  const savedItems = { unsaveItem: jest.fn() };
  const events = { emitAsync: jest.fn().mockResolvedValue([]) };
  const service = new RewatchesService(
    rewatches,
    { now: () => NOW },
    savedItems as unknown as SavedItemsService,
    events as unknown as EventEmitter2,
  );
  return { service, rewatches, savedItems, events };
}

describe('RewatchesService', () => {
  it('starts a rewatch, takes the show off both saved lists and announces the new state', async () => {
    const { service, rewatches, savedItems, events } = setup();

    await service.start(REWATCH);

    expect(rewatches.start).toHaveBeenCalledWith(REWATCH, NOW);
    expect(savedItems.unsaveItem.mock.calls).toEqual(
      Object.values(SAVED_ITEM_LIST).map((list) => [
        'user-1',
        'show-1',
        list,
        ACTION_CONTEXT.REWATCH,
      ]),
    );
    expect(events.emitAsync).toHaveBeenCalledWith(
      UserMediaStateChangedEvent.eventName,
      new UserMediaStateChangedEvent('user-1', 'show-1', 'watching', 'completed'),
    );
  });

  it('announces nothing when the state stays the same', async () => {
    const { service, events } = setup({ change: REWATCH_CHANGE.DONE, transition: null });

    await service.start(REWATCH);

    expect(events.emitAsync).not.toHaveBeenCalled();
  });

  it('keeps the rewatch when a listener of the event fails', async () => {
    const { service, events, savedItems } = setup();
    events.emitAsync.mockRejectedValue(new Error('listener failed'));

    await expect(service.start(REWATCH)).resolves.toBeUndefined();

    expect(savedItems.unsaveItem).toHaveBeenCalledTimes(2);
  });

  it.each([
    [REWATCH_CHANGE.NOT_A_SHOW, ErrorCode.INVALID_INPUT, 400],
    [REWATCH_CHANGE.NOT_WATCHED, ErrorCode.RESOURCE_CONFLICT, 409],
    [REWATCH_CHANGE.NO_EPISODES, ErrorCode.RESOURCE_CONFLICT, 409],
    [REWATCH_CHANGE.ANOTHER_ACTIVE, ErrorCode.RESOURCE_CONFLICT, 409],
    [REWATCH_CHANGE.ID_TAKEN, ErrorCode.RESOURCE_CONFLICT, 409],
  ])(
    'refuses to start when the outcome is %s and leaves the lists',
    async (change, code, status) => {
      const { service, savedItems } = setup({ change, transition: null });

      const refusal = await service.start(REWATCH).catch((error: unknown) => error);

      expect(refusal).toMatchObject({ code });
      expect((refusal as { getStatus: () => number }).getStatus()).toBe(status);
      expect(savedItems.unsaveItem).not.toHaveBeenCalled();
    },
  );

  it('answers that there is no such rewatch to stop', async () => {
    const { service } = setup({ change: REWATCH_CHANGE.NOT_FOUND, transition: null });

    await expect(service.stop(REWATCH)).rejects.toMatchObject({
      code: ErrorCode.RESOURCE_NOT_FOUND,
    });
  });

  it.each(['stop', 'cancel'] as const)('%s leaves the saved lists alone', async (action) => {
    const { service, rewatches, savedItems } = setup();

    await service[action](REWATCH);

    expect(rewatches[action]).toHaveBeenCalledWith(REWATCH, NOW);
    expect(savedItems.unsaveItem).not.toHaveBeenCalled();
  });

  it('gives back the episodes that count as a first watch', async () => {
    const { service, rewatches, events } = setup();

    await expect(service.markWatched(MARKS)).resolves.toEqual(['new']);
    await expect(service.markUnwatched(MARKS)).resolves.toEqual([]);

    expect(rewatches.markWatched).toHaveBeenCalledWith(MARKS, NOW);
    expect(events.emitAsync).toHaveBeenCalledTimes(1);
  });
});
