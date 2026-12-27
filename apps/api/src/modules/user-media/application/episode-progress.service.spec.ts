import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { ErrorCode } from '@/common/enums/error-code.enum';

import { SavedItemsService } from '@/modules/user-actions/application/saved-items.service';
import { SubscriptionsService } from '@/modules/user-actions/application/subscriptions.service';
import { SAVED_ITEM_LIST } from '@/modules/user-actions/domain/entities';
import { CLOCK_PORT } from '@/modules/shared/clock';
import { UNSAVE_CONTEXT } from '../domain/constants/episode-progress.constants';
import { USER_MEDIA_STATE } from '../domain/entities/user-media-state.entity';
import { SHOW_STATUS_PORT, type IShowStatusPort } from '../domain/ports/show-status.port';
import {
  EPISODE_PROGRESS_REPOSITORY,
  type IEpisodeProgressRepository,
  type EpisodeMediaInfo,
  type SeasonProgressInfo,
} from '../domain/repositories/episode-progress.repository.interface';
import { EpisodeProgressService } from './episode-progress.service';
import { RewatchesService } from './rewatches.service';
import { UserMediaService } from './user-media.service';

describe('EpisodeProgressService', () => {
  let service: EpisodeProgressService;

  const NOW = new Date('2026-11-17T12:00:00Z');
  const mockClock = { now: () => NOW };

  const mockEpisodeProgressRepo: jest.Mocked<IEpisodeProgressRepository> = {
    markWatched: jest.fn(),
    markUnwatched: jest.fn(),
    markManyWatched: jest.fn(),
    findEpisodesByNumbers: jest.fn(),
    findAiredRegularEpisodeIds: jest.fn(),
    markManyUnwatched: jest.fn(),
    getWatchedEpisodeIds: jest.fn(),
    getShowProgress: jest.fn(),
    validateEpisodeBatch: jest.fn(),
    getEpisodeMediaInfo: jest.fn(),
    countWatchedForMedia: jest.fn(),
    deleteAllForMedia: jest.fn(),
  };

  const mockUserMediaService = {
    getState: jest.fn(),
    setState: jest.fn(),
    deleteState: jest.fn(),
  };

  const mockSavedItemsService = {
    unsaveItem: jest.fn(),
  };

  const mockSubscriptionsService = {
    autoSubscribeForShow: jest.fn().mockResolvedValue(undefined),
  };

  const mockShowStatusPort: jest.Mocked<IShowStatusPort> = {
    isOngoing: jest.fn().mockResolvedValue(false),
  };

  const mockRewatches = {
    markWatched: jest.fn(),
    markUnwatched: jest.fn(),
    isActive: jest.fn(),
    findProgress: jest.fn(),
  };

  const episodeInfo: EpisodeMediaInfo = {
    episodeId: 'ep-1',
    showId: 'show-1',
    mediaItemId: 'media-1',
    seasonNumber: 1,
    episodeNumber: 1,
    airedFrom: new Date('2024-01-01T00:00:00Z'),
  };

  const undatedEpisodeInfo: EpisodeMediaInfo = { ...episodeInfo, airedFrom: null };
  const upcomingEpisodeInfo: EpisodeMediaInfo = {
    ...episodeInfo,
    airedFrom: new Date('2027-07-09T12:00:00Z'),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EpisodeProgressService,
        { provide: EPISODE_PROGRESS_REPOSITORY, useValue: mockEpisodeProgressRepo },
        { provide: SHOW_STATUS_PORT, useValue: mockShowStatusPort },
        { provide: UserMediaService, useValue: mockUserMediaService },
        { provide: SavedItemsService, useValue: mockSavedItemsService },
        { provide: SubscriptionsService, useValue: mockSubscriptionsService },
        { provide: RewatchesService, useValue: mockRewatches },
        { provide: CLOCK_PORT, useValue: mockClock },
      ],
    }).compile();

    service = module.get(EpisodeProgressService);
    jest.clearAllMocks();
    mockShowStatusPort.isOngoing.mockResolvedValue(false);
    const allAreFirstWatches = async ({ episodeIds }: { episodeIds: string[] }) => episodeIds;
    mockRewatches.markWatched.mockImplementation(allAreFirstWatches);
    mockRewatches.markUnwatched.mockImplementation(allAreFirstWatches);
    mockRewatches.isActive.mockResolvedValue(false);
    mockRewatches.findProgress.mockResolvedValue(null);
    // Default: all episodes belong to one show and all exist
    mockEpisodeProgressRepo.validateEpisodeBatch.mockImplementation(async (ids: string[]) =>
      Promise.resolve({ existingCount: ids.length, distinctShowCount: 1, unairedCount: 0 }),
    );
  });

  describe('markWatched', () => {
    it('should throw NotFoundException when episode not found', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(null);

      await expect(service.markWatched('user-1', 'non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });

    it.each([
      ['has no air date', undatedEpisodeInfo],
      ['airs in the future', upcomingEpisodeInfo],
    ])('should reject an episode that %s', async (_label, info) => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(info);

      await expect(service.markWatched('user-1', 'ep-1')).rejects.toMatchObject({
        code: ErrorCode.EPISODE_NOT_AIRED,
      });
      expect(mockEpisodeProgressRepo.markWatched).not.toHaveBeenCalled();
      expect(mockEpisodeProgressRepo.getShowProgress).not.toHaveBeenCalled();
      expect(mockUserMediaService.setState).not.toHaveBeenCalled();
    });

    it('should count progress as of the injected clock', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([]);
      mockUserMediaService.getState.mockResolvedValue(null);

      await service.markWatched('user-1', 'ep-1');

      expect(mockEpisodeProgressRepo.getShowProgress).toHaveBeenCalledWith('user-1', 'show-1', NOW);
    });

    it('should mark episode as watched', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
        { seasonNumber: 1, watchedCount: 1, totalCount: 10, watchedEpisodeIds: ['ep-1'] },
      ]);
      mockUserMediaService.getState.mockResolvedValue(null);

      await service.markWatched('user-1', 'ep-1');

      expect(mockEpisodeProgressRepo.markWatched).toHaveBeenCalledWith('user-1', 'ep-1');
    });

    describe('auto-state transitions', () => {
      it('should set state to "watching" when first episode is marked (no previous state)', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 1, totalCount: 10, watchedEpisodeIds: ['ep-1'] },
        ]);
        mockUserMediaService.getState.mockResolvedValue(null);

        await service.markWatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).toHaveBeenCalledWith({
          userId: 'user-1',
          mediaItemId: 'media-1',
          state: USER_MEDIA_STATE.WATCHING,
          stateImplied: true,
        });
        expect(mockSavedItemsService.unsaveItem).toHaveBeenCalledWith(
          'user-1',
          'media-1',
          SAVED_ITEM_LIST.FOR_LATER,
          UNSAVE_CONTEXT.AUTO_STARTED_WATCHING,
        );
        expect(mockSavedItemsService.unsaveItem).toHaveBeenCalledWith(
          'user-1',
          'media-1',
          SAVED_ITEM_LIST.CONSIDERING,
          UNSAVE_CONTEXT.AUTO_STARTED_WATCHING,
        );
      });

      it('should set state to "watching" when marking episode and current state is "planned"', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 1, totalCount: 10, watchedEpisodeIds: ['ep-1'] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.PLANNED });

        await service.markWatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).toHaveBeenCalledWith({
          userId: 'user-1',
          mediaItemId: 'media-1',
          state: USER_MEDIA_STATE.WATCHING,
          stateImplied: true,
        });
        expect(mockSavedItemsService.unsaveItem).toHaveBeenCalledWith(
          'user-1',
          'media-1',
          SAVED_ITEM_LIST.FOR_LATER,
          UNSAVE_CONTEXT.AUTO_STARTED_WATCHING,
        );
      });

      it('should call auto-subscribe when state transitions to watching (no previous state)', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 1, totalCount: 10, watchedEpisodeIds: ['ep-1'] },
        ]);
        mockUserMediaService.getState.mockResolvedValue(null);

        await service.markWatched('user-1', 'ep-1');

        expect(mockSubscriptionsService.autoSubscribeForShow).toHaveBeenCalledWith(
          'user-1',
          'media-1',
        );
      });

      it('should call auto-subscribe when state transitions from planned to watching', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 1, totalCount: 10, watchedEpisodeIds: ['ep-1'] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.PLANNED });

        await service.markWatched('user-1', 'ep-1');

        expect(mockSubscriptionsService.autoSubscribeForShow).toHaveBeenCalledWith(
          'user-1',
          'media-1',
        );
      });

      it('should not throw when auto-subscribe fails', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 1, totalCount: 10, watchedEpisodeIds: ['ep-1'] },
        ]);
        mockUserMediaService.getState.mockResolvedValue(null);
        mockSubscriptionsService.autoSubscribeForShow.mockRejectedValue(new Error('Sub error'));

        await expect(service.markWatched('user-1', 'ep-1')).resolves.toBeUndefined();
        expect(mockEpisodeProgressRepo.markWatched).toHaveBeenCalledWith('user-1', 'ep-1');
      });

      it('should call auto-subscribe when user completes show (last episode)', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 10, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.WATCHING });

        await service.markWatched('user-1', 'ep-1');

        expect(mockSubscriptionsService.autoSubscribeForShow).toHaveBeenCalledWith(
          'user-1',
          'media-1',
        );
      });

      it('should NOT call auto-subscribe when user is paused', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 5, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.PAUSED });

        await service.markWatched('user-1', 'ep-1');

        expect(mockSubscriptionsService.autoSubscribeForShow).not.toHaveBeenCalled();
      });

      it('should NOT call auto-subscribe when the show is dropped', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 5, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.DROPPED });

        await service.markWatched('user-1', 'ep-1');

        expect(mockSubscriptionsService.autoSubscribeForShow).not.toHaveBeenCalled();
        expect(mockUserMediaService.setState).not.toHaveBeenCalled();
      });

      it('should call auto-subscribe when already watching', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 5, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.WATCHING });

        await service.markWatched('user-1', 'ep-1');

        expect(mockSubscriptionsService.autoSubscribeForShow).toHaveBeenCalledWith(
          'user-1',
          'media-1',
        );
      });

      it('should NOT change state when marking episode and current state is "watching"', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 5, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.WATCHING });

        await service.markWatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).not.toHaveBeenCalled();
        expect(mockSavedItemsService.unsaveItem).not.toHaveBeenCalled();
      });

      it('should NOT change state when marking episode and current state is "dropped"', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 5, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.DROPPED });

        await service.markWatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).not.toHaveBeenCalled();
        expect(mockSavedItemsService.unsaveItem).not.toHaveBeenCalled();
      });

      it('should NOT change state when marking episode and current state is "paused" (user must explicitly resume)', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 5, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.PAUSED });

        await service.markWatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).not.toHaveBeenCalled();
        expect(mockSavedItemsService.unsaveItem).not.toHaveBeenCalled();
      });

      it('should auto-complete when all episodes are watched', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 10, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.WATCHING });

        await service.markWatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).toHaveBeenCalledWith({
          userId: 'user-1',
          mediaItemId: 'media-1',
          state: USER_MEDIA_STATE.COMPLETED,
          stateImplied: true,
        });
      });

      it('should auto-complete across multiple seasons', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 10, totalCount: 10, watchedEpisodeIds: [] },
          { seasonNumber: 2, watchedCount: 8, totalCount: 8, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.WATCHING });

        await service.markWatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).toHaveBeenCalledWith({
          userId: 'user-1',
          mediaItemId: 'media-1',
          state: USER_MEDIA_STATE.COMPLETED,
          stateImplied: true,
        });
      });

      it('should NOT auto-complete when already completed', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 10, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.COMPLETED });

        await service.markWatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).not.toHaveBeenCalled();
      });

      it('should not throw when state sync fails after single watch', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockRejectedValue(new Error('DB error'));

        await expect(service.markWatched('user-1', 'ep-1')).resolves.toBeUndefined();

        expect(mockEpisodeProgressRepo.markWatched).toHaveBeenCalledWith('user-1', 'ep-1');
      });

      it('should auto-complete when all episodes are watched while paused', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 10, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.PAUSED });

        await service.markWatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).toHaveBeenCalledWith({
          userId: 'user-1',
          mediaItemId: 'media-1',
          state: USER_MEDIA_STATE.COMPLETED,
          stateImplied: true,
        });
      });

      it('should set caught_up when all episodes watched and show is ongoing', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 10, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.WATCHING });
        mockShowStatusPort.isOngoing.mockResolvedValue(true);

        await service.markWatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).toHaveBeenCalledWith({
          userId: 'user-1',
          mediaItemId: 'media-1',
          state: USER_MEDIA_STATE.CAUGHT_UP,
          stateImplied: true,
        });
      });

      it('should NOT set caught_up when already caught_up', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 10, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.CAUGHT_UP });
        mockShowStatusPort.isOngoing.mockResolvedValue(true);

        await service.markWatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).not.toHaveBeenCalled();
      });

      it('should transition caught_up to watching when new episodes exist and user watches one', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 8, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.CAUGHT_UP });

        await service.markWatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).toHaveBeenCalledWith({
          userId: 'user-1',
          mediaItemId: 'media-1',
          state: USER_MEDIA_STATE.WATCHING,
          stateImplied: true,
        });
      });

      it('should set caught_up when all AIRED episodes watched (future episodes excluded by repo)', async () => {
        // Simulates: show has 30 total eps, but only 27 aired. Repo returns only aired.
        // User watched all 27 aired → caught_up (not "watching 27/30")
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 15, totalCount: 15, watchedEpisodeIds: [] },
          { seasonNumber: 2, watchedCount: 12, totalCount: 12, watchedEpisodeIds: [] },
          // S2 has 3 more eps in DB but air_date > NOW() — repo excludes them
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.WATCHING });
        mockShowStatusPort.isOngoing.mockResolvedValue(true);

        await service.markWatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).toHaveBeenCalledWith({
          userId: 'user-1',
          mediaItemId: 'media-1',
          state: USER_MEDIA_STATE.CAUGHT_UP,
          stateImplied: true,
        });
        expect(mockShowStatusPort.isOngoing).toHaveBeenCalledWith('show-1');
      });

      it.each([
        ['caught_up', true, USER_MEDIA_STATE.CAUGHT_UP],
        ['completed', false, USER_MEDIA_STATE.COMPLETED],
      ])(
        'should remove the show from both plan lists when the first marks finish it (%s)',
        async (_label, isOngoing, targetState) => {
          mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
          mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
            { seasonNumber: 1, watchedCount: 6, totalCount: 6, watchedEpisodeIds: [] },
          ]);
          mockUserMediaService.getState.mockResolvedValue(null);
          mockShowStatusPort.isOngoing.mockResolvedValue(isOngoing);

          await service.markWatched('user-1', 'ep-1');

          expect(mockUserMediaService.setState).toHaveBeenCalledWith(
            expect.objectContaining({ state: targetState }),
          );
          expect(mockSavedItemsService.unsaveItem).toHaveBeenCalledTimes(2);
          expect(mockSavedItemsService.unsaveItem).toHaveBeenCalledWith(
            'user-1',
            'media-1',
            SAVED_ITEM_LIST.FOR_LATER,
            UNSAVE_CONTEXT.AUTO_FINISHED_AIRED,
          );
          expect(mockSavedItemsService.unsaveItem).toHaveBeenCalledWith(
            'user-1',
            'media-1',
            SAVED_ITEM_LIST.CONSIDERING,
            UNSAVE_CONTEXT.AUTO_FINISHED_AIRED,
          );
          expect(
            mockSubscriptionsService.autoSubscribeForShow.mock.invocationCallOrder[0],
          ).toBeLessThan(mockSavedItemsService.unsaveItem.mock.invocationCallOrder[0]);
        },
      );
    });
  });

  describe('markImportedEpisodes', () => {
    const numbered = (
      episodeId: string,
      seasonNumber: number,
      episodeNumber: number,
      airedFrom: Date | null,
    ) => ({ episodeId, seasonNumber, episodeNumber, airedFrom });

    it('marks only the episodes that have aired and returns how many', async () => {
      mockEpisodeProgressRepo.findEpisodesByNumbers.mockResolvedValue([
        numbered('ep-1', 1, 1, new Date('2024-04-10T00:00:00Z')),
        numbered('ep-2', 1, 2, new Date('2024-04-10T00:00:00Z')),
        numbered('ep-3', 2, 1, new Date('2027-01-01T00:00:00Z')),
        numbered('ep-4', 0, 1, null),
      ]);
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([]);
      mockUserMediaService.getState.mockResolvedValue(null);

      const marked = await service.markImportedEpisodes('user-1', 'media-1', [
        { season: 1, episode: 1 },
        { season: 1, episode: 2 },
        { season: 2, episode: 1 },
        { season: 0, episode: 1 },
      ]);

      expect(marked).toBe(2);
      expect(mockEpisodeProgressRepo.findEpisodesByNumbers).toHaveBeenCalledWith('media-1', [
        { season: 1, episode: 1 },
        { season: 1, episode: 2 },
        { season: 2, episode: 1 },
        { season: 0, episode: 1 },
      ]);
      expect(mockEpisodeProgressRepo.markManyWatched).toHaveBeenCalledWith(
        'user-1',
        ['ep-1', 'ep-2'],
        new Map(),
      );
    });

    it('keeps the watch time from the source, never before airing or after now', async () => {
      mockEpisodeProgressRepo.findEpisodesByNumbers.mockResolvedValue([
        numbered('ep-1', 1, 1, new Date('2024-04-10T00:00:00Z')),
        numbered('ep-2', 1, 2, new Date('2024-04-17T00:00:00Z')),
        numbered('ep-3', 1, 3, new Date('2024-04-24T00:00:00Z')),
        numbered('ep-4', 1, 4, new Date('2024-05-01T00:00:00Z')),
      ]);
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([]);
      mockUserMediaService.getState.mockResolvedValue(null);

      await service.markImportedEpisodes('user-1', 'media-1', [
        { season: 1, episode: 1, watchedAt: '2024-05-02T20:00:00.000Z' },
        { season: 1, episode: 2, watchedAt: '2020-01-01T00:00:00.000Z' },
        { season: 1, episode: 3, watchedAt: '2030-01-01T00:00:00.000Z' },
        { season: 1, episode: 4 },
      ]);

      const watchedAt = mockEpisodeProgressRepo.markManyWatched.mock.calls[0][2] as Map<
        string,
        Date
      >;
      expect(Object.fromEntries([...watchedAt].map(([id, at]) => [id, at.toISOString()]))).toEqual({
        'ep-1': '2024-05-02T20:00:00.000Z',
        'ep-2': '2024-04-17T00:00:00.000Z',
        'ep-3': NOW.toISOString(),
      });
    });

    it('does not subscribe to notifications for imported episodes, unlike a manual batch', async () => {
      mockEpisodeProgressRepo.findEpisodesByNumbers.mockResolvedValue([
        numbered('ep-1', 1, 1, new Date('2024-04-10T00:00:00Z')),
      ]);
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([]);
      mockUserMediaService.getState.mockResolvedValue(null);

      await service.markImportedEpisodes('user-1', 'media-1', [{ season: 1, episode: 1 }]);
      expect(mockSubscriptionsService.autoSubscribeForShow).not.toHaveBeenCalled();
      expect(mockUserMediaService.setState).toHaveBeenCalledWith(
        expect.objectContaining({ state: 'watching' }),
      );

      await service.markBatchWatched('user-1', ['ep-1']);
      expect(mockSubscriptionsService.autoSubscribeForShow).toHaveBeenCalledTimes(1);
    });

    it('marks nothing when none of the episodes is in the catalog', async () => {
      mockEpisodeProgressRepo.findEpisodesByNumbers.mockResolvedValue([]);

      await expect(
        service.markImportedEpisodes('user-1', 'media-1', [{ season: 9, episode: 9 }]),
      ).resolves.toBe(0);
      expect(mockEpisodeProgressRepo.markManyWatched).not.toHaveBeenCalled();
    });
  });

  describe('markAllAiredWatched', () => {
    it('marks every aired regular episode as of the clock with an unknown date, without subscribing', async () => {
      mockEpisodeProgressRepo.findAiredRegularEpisodeIds.mockResolvedValue(['ep-1', 'ep-2']);
      mockEpisodeProgressRepo.validateEpisodeBatch.mockResolvedValue({
        existingCount: 2,
        distinctShowCount: 1,
        unairedCount: 0,
      });
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([]);
      mockUserMediaService.getState.mockResolvedValue(null);

      await expect(service.markAllAiredWatched('user-1', 'media-1')).resolves.toBe(2);

      expect(mockEpisodeProgressRepo.findAiredRegularEpisodeIds).toHaveBeenCalledWith(
        'media-1',
        NOW,
      );
      expect(mockEpisodeProgressRepo.markManyWatched).toHaveBeenCalledWith(
        'user-1',
        ['ep-1', 'ep-2'],
        new Map(),
      );
      expect(mockSubscriptionsService.autoSubscribeForShow).not.toHaveBeenCalled();
    });

    it('does nothing for a show with no aired episodes', async () => {
      mockEpisodeProgressRepo.findAiredRegularEpisodeIds.mockResolvedValue([]);
      await expect(service.markAllAiredWatched('user-1', 'media-1')).resolves.toBe(0);
      expect(mockEpisodeProgressRepo.markManyWatched).not.toHaveBeenCalled();
    });
  });

  describe('markBatchWatched', () => {
    it('should throw NotFoundException when first episode not found', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(null);

      await expect(service.markBatchWatched('user-1', ['non-existent'])).rejects.toThrow(
        NotFoundException,
      );
    });

    it.each([
      ['has no air date', undatedEpisodeInfo],
      ['airs in the future', upcomingEpisodeInfo],
    ])(
      'should reject a single episode that %s without querying the batch',
      async (_label, info) => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(info);

        await expect(service.markBatchWatched('user-1', ['ep-1'])).rejects.toMatchObject({
          code: ErrorCode.EPISODE_NOT_AIRED,
        });
        expect(mockEpisodeProgressRepo.validateEpisodeBatch).not.toHaveBeenCalled();
        expect(mockEpisodeProgressRepo.markManyWatched).not.toHaveBeenCalled();
        expect(mockUserMediaService.setState).not.toHaveBeenCalled();
      },
    );

    it('should validate a multi-episode batch as of the injected clock', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([]);
      mockUserMediaService.getState.mockResolvedValue(null);

      await service.markBatchWatched('user-1', ['ep-1', 'ep-2']);

      expect(mockEpisodeProgressRepo.validateEpisodeBatch).toHaveBeenCalledWith(
        ['ep-1', 'ep-2'],
        NOW,
      );
      expect(mockEpisodeProgressRepo.markManyWatched).toHaveBeenCalledWith(
        'user-1',
        ['ep-1', 'ep-2'],
        undefined,
      );
    });

    it('should reject the whole batch when any episode has not aired', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.validateEpisodeBatch.mockResolvedValue({
        existingCount: 3,
        distinctShowCount: 1,
        unairedCount: 2,
      });

      await expect(
        service.markBatchWatched('user-1', ['ep-1', 'ep-2', 'ep-3']),
      ).rejects.toMatchObject({ code: ErrorCode.EPISODE_NOT_AIRED });
      expect(mockEpisodeProgressRepo.validateEpisodeBatch).toHaveBeenCalledWith(
        ['ep-1', 'ep-2', 'ep-3'],
        NOW,
      );
      expect(mockEpisodeProgressRepo.markManyWatched).not.toHaveBeenCalled();
    });

    it('should call markManyWatched with all episode IDs', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
        { seasonNumber: 1, watchedCount: 3, totalCount: 10, watchedEpisodeIds: [] },
      ]);
      mockUserMediaService.getState.mockResolvedValue(null);

      await service.markBatchWatched('user-1', ['ep-1', 'ep-2', 'ep-3']);

      expect(mockEpisodeProgressRepo.markManyWatched).toHaveBeenCalledWith(
        'user-1',
        ['ep-1', 'ep-2', 'ep-3'],
        undefined,
      );
    });

    it('should run state transition logic only once for the batch', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
        { seasonNumber: 1, watchedCount: 3, totalCount: 10, watchedEpisodeIds: [] },
      ]);
      mockUserMediaService.getState.mockResolvedValue(null);

      await service.markBatchWatched('user-1', ['ep-1', 'ep-2', 'ep-3']);

      expect(mockEpisodeProgressRepo.getShowProgress).toHaveBeenCalledTimes(1);
      expect(mockUserMediaService.getState).toHaveBeenCalledTimes(1);
    });

    it('should auto-set to watching when no previous state', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
        { seasonNumber: 1, watchedCount: 5, totalCount: 10, watchedEpisodeIds: [] },
      ]);
      mockUserMediaService.getState.mockResolvedValue(null);

      await service.markBatchWatched('user-1', ['ep-1', 'ep-2']);

      expect(mockUserMediaService.setState).toHaveBeenCalledWith({
        userId: 'user-1',
        mediaItemId: 'media-1',
        state: USER_MEDIA_STATE.WATCHING,
        stateImplied: true,
      });
    });

    it('should auto-complete when all episodes watched', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
        { seasonNumber: 1, watchedCount: 10, totalCount: 10, watchedEpisodeIds: [] },
      ]);
      mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.WATCHING });

      await service.markBatchWatched('user-1', ['ep-1', 'ep-2']);

      expect(mockUserMediaService.setState).toHaveBeenCalledWith({
        userId: 'user-1',
        mediaItemId: 'media-1',
        state: USER_MEDIA_STATE.COMPLETED,
        stateImplied: true,
      });
    });

    it('should NOT change state when paused (unless all watched)', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
        { seasonNumber: 1, watchedCount: 5, totalCount: 10, watchedEpisodeIds: [] },
      ]);
      mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.PAUSED });

      await service.markBatchWatched('user-1', ['ep-1', 'ep-2']);

      expect(mockUserMediaService.setState).not.toHaveBeenCalled();
    });

    it('should not throw when state sync fails after batch watch', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockRejectedValue(new Error('DB error'));

      await expect(service.markBatchWatched('user-1', ['ep-1', 'ep-2'])).resolves.toBeUndefined();

      expect(mockEpisodeProgressRepo.markManyWatched).toHaveBeenCalledWith(
        'user-1',
        ['ep-1', 'ep-2'],
        undefined,
      );
    });

    it('should throw BadRequestException when some episodes do not exist', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.validateEpisodeBatch.mockResolvedValue({
        existingCount: 1,
        distinctShowCount: 1,
        unairedCount: 0,
      });

      await expect(service.markBatchWatched('user-1', ['ep-1', 'nonexistent-ep'])).rejects.toThrow(
        BadRequestException,
      );

      expect(mockEpisodeProgressRepo.markManyWatched).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when episodes belong to different shows', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.validateEpisodeBatch.mockResolvedValue({
        existingCount: 2,
        distinctShowCount: 2,
        unairedCount: 0,
      });

      await expect(service.markBatchWatched('user-1', ['ep-1', 'ep-2'])).rejects.toThrow(
        BadRequestException,
      );

      expect(mockEpisodeProgressRepo.markManyWatched).not.toHaveBeenCalled();
    });

    it('should skip batch validation for single episode', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
        { seasonNumber: 1, watchedCount: 1, totalCount: 10, watchedEpisodeIds: [] },
      ]);
      mockUserMediaService.getState.mockResolvedValue(null);

      await service.markBatchWatched('user-1', ['ep-1']);

      expect(mockEpisodeProgressRepo.validateEpisodeBatch).not.toHaveBeenCalled();
      expect(mockEpisodeProgressRepo.markManyWatched).toHaveBeenCalled();
    });
  });

  describe('markUnwatched', () => {
    it('should unmark an episode that has no air date', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(undatedEpisodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([]);
      mockUserMediaService.getState.mockResolvedValue(null);

      await service.markUnwatched('user-1', 'ep-1');

      expect(mockEpisodeProgressRepo.markUnwatched).toHaveBeenCalledWith('user-1', 'ep-1');
    });

    it('should mark episode as unwatched', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
        { seasonNumber: 1, watchedCount: 5, totalCount: 10, watchedEpisodeIds: [] },
      ]);
      mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.WATCHING });

      await service.markUnwatched('user-1', 'ep-1');

      expect(mockEpisodeProgressRepo.markUnwatched).toHaveBeenCalledWith('user-1', 'ep-1');
    });

    it('should do nothing when episode info not found', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(null);

      await service.markUnwatched('user-1', 'non-existent');

      expect(mockEpisodeProgressRepo.markUnwatched).toHaveBeenCalled();
      expect(mockUserMediaService.deleteState).not.toHaveBeenCalled();
    });

    it('should not throw when state sync fails after single unwatch', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockRejectedValue(new Error('DB error'));

      await expect(service.markUnwatched('user-1', 'ep-1')).resolves.toBeUndefined();

      expect(mockEpisodeProgressRepo.markUnwatched).toHaveBeenCalledWith('user-1', 'ep-1');
    });

    describe('auto-state transitions', () => {
      describe('0 watched episodes', () => {
        const zeroWatched = () => {
          mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
          mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
            { seasonNumber: 1, watchedCount: 0, totalCount: 10, watchedEpisodeIds: [] },
            { seasonNumber: 2, watchedCount: 0, totalCount: 8, watchedEpisodeIds: [] },
          ]);
        };

        it('deletes the row that only exists because of episode marks', async () => {
          zeroWatched();
          mockUserMediaService.getState.mockResolvedValue({
            state: USER_MEDIA_STATE.WATCHING,
            stateImplied: true,
            rating: null,
            notes: null,
          });

          await service.markUnwatched('user-1', 'ep-1');

          expect(mockUserMediaService.deleteState).toHaveBeenCalledWith('user-1', 'media-1');
          expect(mockUserMediaService.setState).not.toHaveBeenCalled();
        });

        it('keeps a show the user put in watching themselves', async () => {
          zeroWatched();
          mockUserMediaService.getState.mockResolvedValue({
            state: USER_MEDIA_STATE.WATCHING,
            stateImplied: false,
            rating: null,
            notes: null,
          });

          await service.markUnwatched('user-1', 'ep-1');

          expect(mockUserMediaService.deleteState).not.toHaveBeenCalled();
          expect(mockUserMediaService.setState).not.toHaveBeenCalled();
        });

        it.each([
          ['a rating', { rating: 80, notes: null }],
          ['a zero rating', { rating: 0, notes: null }],
          ['notes', { rating: null, notes: 'remember this' }],
        ])('keeps an implied row that has %s', async (_label, userData) => {
          zeroWatched();
          mockUserMediaService.getState.mockResolvedValue({
            state: USER_MEDIA_STATE.WATCHING,
            stateImplied: true,
            ...userData,
          });

          await service.markUnwatched('user-1', 'ep-1');

          expect(mockUserMediaService.deleteState).not.toHaveBeenCalled();
          expect(mockUserMediaService.setState).not.toHaveBeenCalled();
        });

        it.each([USER_MEDIA_STATE.COMPLETED, USER_MEDIA_STATE.CAUGHT_UP])(
          'moves explicit %s back to watching instead of deleting',
          async (state) => {
            zeroWatched();
            mockUserMediaService.getState.mockResolvedValue({
              state,
              stateImplied: false,
              rating: null,
              notes: null,
            });

            await service.markBatchUnwatched('user-1', ['ep-1']);

            expect(mockUserMediaService.deleteState).not.toHaveBeenCalled();
            expect(mockUserMediaService.setState).toHaveBeenCalledWith({
              userId: 'user-1',
              mediaItemId: 'media-1',
              state: USER_MEDIA_STATE.WATCHING,
              stateImplied: true,
            });
          },
        );

        it.each([USER_MEDIA_STATE.PAUSED, USER_MEDIA_STATE.DROPPED, USER_MEDIA_STATE.PLANNED])(
          'leaves explicit %s state untouched',
          async (state) => {
            zeroWatched();
            mockUserMediaService.getState.mockResolvedValue({
              state,
              stateImplied: false,
              rating: null,
              notes: null,
            });

            await service.markUnwatched('user-1', 'ep-1');

            expect(mockUserMediaService.deleteState).not.toHaveBeenCalled();
            expect(mockUserMediaService.setState).not.toHaveBeenCalled();
          },
        );
      });

      it('should revert from "completed" to "watching" when episode is unmarked', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 9, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.COMPLETED });

        await service.markUnwatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).toHaveBeenCalledWith({
          userId: 'user-1',
          mediaItemId: 'media-1',
          state: USER_MEDIA_STATE.WATCHING,
          stateImplied: true,
        });
      });

      it('should revert from "caught_up" to "watching" when episode is unmarked', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 9, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.CAUGHT_UP });

        await service.markUnwatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).toHaveBeenCalledWith({
          userId: 'user-1',
          mediaItemId: 'media-1',
          state: USER_MEDIA_STATE.WATCHING,
          stateImplied: true,
        });
      });

      it('should NOT change state when unmarking and state is "watching"', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 5, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.WATCHING });

        await service.markUnwatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).not.toHaveBeenCalled();
        expect(mockUserMediaService.deleteState).not.toHaveBeenCalled();
      });

      it('should do nothing when no user media state exists', async () => {
        mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
        mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
          { seasonNumber: 1, watchedCount: 5, totalCount: 10, watchedEpisodeIds: [] },
        ]);
        mockUserMediaService.getState.mockResolvedValue(null);

        await service.markUnwatched('user-1', 'ep-1');

        expect(mockUserMediaService.setState).not.toHaveBeenCalled();
        expect(mockUserMediaService.deleteState).not.toHaveBeenCalled();
      });
    });
  });

  describe('markBatchUnwatched', () => {
    it('should still unmark episodes that have not aired', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(undatedEpisodeInfo);
      mockEpisodeProgressRepo.validateEpisodeBatch.mockResolvedValue({
        existingCount: 2,
        distinctShowCount: 1,
        unairedCount: 2,
      });
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([]);
      mockUserMediaService.getState.mockResolvedValue(null);

      await service.markBatchUnwatched('user-1', ['ep-1', 'ep-2']);

      expect(mockEpisodeProgressRepo.markManyUnwatched).toHaveBeenCalledWith('user-1', [
        'ep-1',
        'ep-2',
      ]);
    });

    it('should call markManyUnwatched with all episode IDs', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
        { seasonNumber: 1, watchedCount: 5, totalCount: 10, watchedEpisodeIds: [] },
      ]);
      mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.WATCHING });

      await service.markBatchUnwatched('user-1', ['ep-1', 'ep-2', 'ep-3']);

      expect(mockEpisodeProgressRepo.markManyUnwatched).toHaveBeenCalledWith('user-1', [
        'ep-1',
        'ep-2',
        'ep-3',
      ]);
    });

    it('should throw NotFoundException when first episode not found', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(null);

      await expect(service.markBatchUnwatched('user-1', ['non-existent'])).rejects.toThrow(
        NotFoundException,
      );

      expect(mockEpisodeProgressRepo.markManyUnwatched).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when some episodes do not exist', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.validateEpisodeBatch.mockResolvedValue({
        existingCount: 1,
        distinctShowCount: 1,
        unairedCount: 0,
      });

      await expect(
        service.markBatchUnwatched('user-1', ['ep-1', 'nonexistent-ep']),
      ).rejects.toThrow(BadRequestException);

      expect(mockEpisodeProgressRepo.markManyUnwatched).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when episodes belong to different shows', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.validateEpisodeBatch.mockResolvedValue({
        existingCount: 2,
        distinctShowCount: 2,
        unairedCount: 0,
      });

      await expect(service.markBatchUnwatched('user-1', ['ep-1', 'ep-2'])).rejects.toThrow(
        BadRequestException,
      );

      expect(mockEpisodeProgressRepo.markManyUnwatched).not.toHaveBeenCalled();
    });

    it('should delete an implied state when all episodes unmarked', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
        { seasonNumber: 1, watchedCount: 0, totalCount: 10, watchedEpisodeIds: [] },
      ]);
      mockUserMediaService.getState.mockResolvedValue({
        state: USER_MEDIA_STATE.WATCHING,
        stateImplied: true,
        rating: null,
        notes: null,
      });

      await service.markBatchUnwatched('user-1', ['ep-1', 'ep-2']);

      expect(mockUserMediaService.deleteState).toHaveBeenCalledWith('user-1', 'media-1');
    });

    it('should revert completed to watching when some episodes remain', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
        { seasonNumber: 1, watchedCount: 5, totalCount: 10, watchedEpisodeIds: [] },
      ]);
      mockUserMediaService.getState.mockResolvedValue({ state: USER_MEDIA_STATE.COMPLETED });

      await service.markBatchUnwatched('user-1', ['ep-1', 'ep-2']);

      expect(mockUserMediaService.setState).toHaveBeenCalledWith({
        userId: 'user-1',
        mediaItemId: 'media-1',
        state: USER_MEDIA_STATE.WATCHING,
        stateImplied: true,
      });
    });

    it('should not throw when state sync fails after batch unwatch', async () => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
      mockEpisodeProgressRepo.getShowProgress.mockRejectedValue(new Error('DB error'));

      await expect(service.markBatchUnwatched('user-1', ['ep-1', 'ep-2'])).resolves.toBeUndefined();

      expect(mockEpisodeProgressRepo.markManyUnwatched).toHaveBeenCalledWith('user-1', [
        'ep-1',
        'ep-2',
      ]);
    });
  });

  describe('getShowProgress', () => {
    it('should return progress from repository', async () => {
      const progress: SeasonProgressInfo[] = [
        { seasonNumber: 1, watchedCount: 5, totalCount: 10, watchedEpisodeIds: ['ep-1', 'ep-2'] },
      ];
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue(progress);

      const result = await service.getShowProgress('user-1', 'show-1');

      expect(result).toEqual({ seasons: progress, rewatch: null });
      expect(mockEpisodeProgressRepo.getShowProgress).toHaveBeenCalledWith('user-1', 'show-1', NOW);
    });

    it('answers with the progress of the rewatch and names the episodes that are new', async () => {
      mockEpisodeProgressRepo.getShowProgress.mockResolvedValue([
        { seasonNumber: 1, watchedCount: 2, totalCount: 2, watchedEpisodeIds: ['ep-1', 'ep-2'] },
        { seasonNumber: 2, watchedCount: 0, totalCount: 1, watchedEpisodeIds: [] },
      ]);
      mockRewatches.findProgress.mockResolvedValue({
        viewingId: 'viewing-1',
        number: 2,
        episodes: [
          { episodeId: 'ep-1', seasonNumber: 1, isWatched: true },
          { episodeId: 'ep-2', seasonNumber: 1, isWatched: false },
        ],
        newEpisodeIds: ['ep-3'],
      });

      const { seasons, rewatch } = await service.getShowProgress('user-1', 'show-1');

      expect(seasons).toEqual([
        { seasonNumber: 1, watchedCount: 1, totalCount: 2, watchedEpisodeIds: ['ep-1'] },
        { seasonNumber: 2, watchedCount: 0, totalCount: 1, watchedEpisodeIds: [] },
      ]);
      expect(rewatch).toEqual({ viewingId: 'viewing-1', number: 2, newEpisodeIds: ['ep-3'] });
    });
  });

  describe('while the show is watched again', () => {
    beforeEach(() => {
      mockEpisodeProgressRepo.getEpisodeMediaInfo.mockResolvedValue(episodeInfo);
    });

    it('leaves the first watch alone when the mark belongs to the rewatch', async () => {
      mockRewatches.markWatched.mockResolvedValue([]);
      mockRewatches.markUnwatched.mockResolvedValue([]);

      await service.markWatched('user-1', 'ep-1');
      await service.markBatchWatched('user-1', ['ep-1', 'ep-2']);
      await service.markUnwatched('user-1', 'ep-1');
      await service.markBatchUnwatched('user-1', ['ep-1', 'ep-2']);

      expect(mockRewatches.markWatched).toHaveBeenCalledWith({
        userId: 'user-1',
        mediaItemId: 'media-1',
        episodeIds: ['ep-1', 'ep-2'],
      });
      expect(mockEpisodeProgressRepo.markWatched).not.toHaveBeenCalled();
      expect(mockEpisodeProgressRepo.markManyWatched).not.toHaveBeenCalled();
      expect(mockEpisodeProgressRepo.markUnwatched).not.toHaveBeenCalled();
      expect(mockEpisodeProgressRepo.markManyUnwatched).not.toHaveBeenCalled();
      expect(mockUserMediaService.setState).not.toHaveBeenCalled();
      expect(mockSubscriptionsService.autoSubscribeForShow).not.toHaveBeenCalled();
    });

    it('records an episode that came out after the start as a first watch and keeps the state', async () => {
      mockRewatches.markWatched.mockResolvedValue(['ep-new']);
      mockRewatches.isActive.mockResolvedValue(true);

      await service.markBatchWatched('user-1', ['ep-1', 'ep-new']);

      expect(mockEpisodeProgressRepo.markManyWatched).toHaveBeenCalledWith(
        'user-1',
        ['ep-new'],
        undefined,
      );
      expect(mockUserMediaService.setState).not.toHaveBeenCalled();
    });

    it('keeps the state when such an episode is unmarked', async () => {
      mockRewatches.isActive.mockResolvedValue(true);

      await service.markUnwatched('user-1', 'ep-1');

      expect(mockEpisodeProgressRepo.markUnwatched).toHaveBeenCalledWith('user-1', 'ep-1');
      expect(mockUserMediaService.setState).not.toHaveBeenCalled();
      expect(mockUserMediaService.deleteState).not.toHaveBeenCalled();
    });

    it('takes episodes from an import as the first watch', async () => {
      mockEpisodeProgressRepo.findAiredRegularEpisodeIds.mockResolvedValue(['ep-1', 'ep-2']);
      mockRewatches.isActive.mockResolvedValue(true);

      await service.markAllAiredWatched('user-1', 'media-1');

      expect(mockRewatches.markWatched).not.toHaveBeenCalled();
      expect(mockEpisodeProgressRepo.markManyWatched).toHaveBeenCalled();
    });
  });
});
