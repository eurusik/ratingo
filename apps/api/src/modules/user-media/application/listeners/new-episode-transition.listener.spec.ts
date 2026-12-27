import { EventEmitter2 } from '@nestjs/event-emitter';

import type {
  FinishedShowState,
  UserMediaState,
} from '@/modules/user-media/domain/entities/user-media-state.entity';
import { UserMediaStateChangedEvent } from '@/modules/user-media/domain/events/user-media-state-changed.event';
import type { IUserMediaStateRepository } from '@/modules/user-media/domain/repositories/user-media-state.repository.interface';

import { NewEpisodeTransitionListener } from './new-episode-transition.listener';

const NOW = new Date('2026-11-20T08:00:00Z');

function watchingState(userId: string): UserMediaState {
  return {
    id: `${userId}-media-1`,
    userId,
    mediaItemId: 'media-1',
    state: 'watching',
    rating: null,
    progress: null,
    notes: null,
    stateImplied: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

describe('NewEpisodeTransitionListener', () => {
  let listener: NewEpisodeTransitionListener;
  let repo: jest.Mocked<Pick<IUserMediaStateRepository, 'bulkReturnToWatchingOnNewEpisode'>>;
  let eventEmitter: jest.Mocked<Pick<EventEmitter2, 'emit'>>;

  function movedFrom(viewers: Partial<Record<FinishedShowState, string[] | Error>>) {
    repo.bulkReturnToWatchingOnNewEpisode.mockImplementation(async (_mediaItemId, state) => {
      const moved = viewers[state] ?? [];
      if (moved instanceof Error) throw moved;
      return moved.map(watchingState);
    });
  }

  beforeEach(() => {
    repo = { bulkReturnToWatchingOnNewEpisode: jest.fn().mockResolvedValue([]) };
    eventEmitter = { emit: jest.fn() };
    listener = new NewEpisodeTransitionListener(
      repo as unknown as IUserMediaStateRepository,
      eventEmitter as unknown as EventEmitter2,
      { now: () => NOW },
    );
  });

  it('checks caught-up and completed viewers as of the injected clock', async () => {
    await listener.handle({ mediaItemId: 'media-1' });

    expect(repo.bulkReturnToWatchingOnNewEpisode.mock.calls).toEqual([
      ['media-1', 'caught_up', NOW],
      ['media-1', 'completed', NOW],
    ]);
  });

  it('announces every moved viewer with the state they left', async () => {
    movedFrom({ caught_up: ['user-1', 'user-2'], completed: ['user-3'] });

    await listener.handle({ mediaItemId: 'media-1' });

    expect(eventEmitter.emit.mock.calls).toEqual(
      [
        ['user-1', 'caught_up'],
        ['user-2', 'caught_up'],
        ['user-3', 'completed'],
      ].map(([userId, previousState]) => [
        UserMediaStateChangedEvent.eventName,
        expect.objectContaining({
          userId,
          mediaItemId: 'media-1',
          newState: 'watching',
          previousState,
        }),
      ]),
    );
  });

  it('stays silent when nobody moved', async () => {
    await listener.handle({ mediaItemId: 'media-1' });

    expect(eventEmitter.emit).not.toHaveBeenCalled();
  });

  it('still moves completed viewers when the caught-up update fails', async () => {
    movedFrom({ caught_up: new Error('DB error'), completed: ['user-3'] });

    await listener.handle({ mediaItemId: 'media-1' });

    expect(eventEmitter.emit).toHaveBeenCalledTimes(1);
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      UserMediaStateChangedEvent.eventName,
      expect.objectContaining({ userId: 'user-3', previousState: 'completed' }),
    );
  });
});
