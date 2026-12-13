import { Test, TestingModule } from '@nestjs/testing';
import { PublicUsersController } from './public-users.controller';
import { UsersService } from '@/modules/users/application/users.service';
import { NotFoundException } from '@nestjs/common';
import { PublicUserMediaService } from '@/modules/users/application/public-user-media.service';
import { UserCardService } from '@/modules/users/application/user-card.service';

describe('PublicUsersController', () => {
  let controller: PublicUsersController;
  const usersService = {
    getPublicProfileByUsername: jest.fn(),
  };
  const publicUserMediaService = {
    getRatings: jest.fn(),
    getWatchlist: jest.fn(),
    getHistory: jest.fn(),
  };
  const userCardService = {
    getCard: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PublicUsersController],
      providers: [
        { provide: UsersService, useValue: usersService },
        { provide: PublicUserMediaService, useValue: publicUserMediaService },
        { provide: UserCardService, useValue: userCardService },
      ],
    }).compile();

    controller = module.get<PublicUsersController>(PublicUsersController);
    jest.clearAllMocks();
  });

  it('should return public profile when visible', async () => {
    const profile = {
      id: 'u1',
      username: 'john',
      avatarUrl: null,
      bio: null,
      location: null,
      website: null,
      createdAt: new Date(),
      privacy: {
        isProfilePublic: true,
        showWatchHistory: true,
        showRatings: true,
        allowFollowers: true,
      },
    };

    usersService.getPublicProfileByUsername.mockResolvedValue(profile);

    const result = await controller.getPublicProfile('john', { id: 'viewer-1', role: 'user' });

    expect(usersService.getPublicProfileByUsername).toHaveBeenCalledWith('john', {
      id: 'viewer-1',
      role: 'user',
    });
    expect(result).toEqual(profile);
  });

  it('should throw NotFound when profile is not visible', async () => {
    usersService.getPublicProfileByUsername.mockResolvedValue(null);

    await expect(controller.getPublicProfile('private-user', null)).rejects.toThrow(
      NotFoundException,
    );
    expect(usersService.getPublicProfileByUsername).toHaveBeenCalledWith('private-user', null);
  });

  it('ratings should throw NotFound when section not visible', async () => {
    publicUserMediaService.getRatings.mockResolvedValue(null);

    await expect(
      controller.getRatings('john', null, { limit: 20, offset: 0 } as any),
    ).rejects.toThrow(NotFoundException);
  });

  it('watchlist should return list when visible', async () => {
    publicUserMediaService.getWatchlist.mockResolvedValue({ total: 1, data: [{ id: 's1' }] });
    const res = await controller.getWatchlist('john', { id: 'v1', role: 'user' }, {
      limit: 20,
      offset: 0,
    } as any);
    expect(res.data).toEqual([{ id: 's1' }]);
    expect(res.meta.total).toBe(1);
  });

  describe('getCard', () => {
    it('returns the card for the asked title', async () => {
      const joinedAt = new Date('2026-03-01T00:00:00Z');
      userCardService.getCard.mockResolvedValue({
        id: 'u1',
        username: 'john',
        avatarUrl: null,
        joinedAt,
        tracked: { shows: 3, movies: 5 },
        progressHere: { kind: 'movie', watched: true },
      });

      const card = await controller.getCard('u1', { mediaItemId: 'm1' }, { id: 'viewer' });

      expect(userCardService.getCard).toHaveBeenCalledWith('u1', { id: 'viewer' }, 'm1');
      expect(card).toEqual({
        id: 'u1',
        username: 'john',
        avatarUrl: null,
        joinedAt,
        tracked: { shows: 3, movies: 5 },
        progressHere: { kind: 'movie', season: null, episode: null, finished: true },
      });
    });

    it('answers 404 when the profile is not visible', async () => {
      userCardService.getCard.mockResolvedValue(null);
      const error = await controller.getCard('u1', {}, null).catch((e: unknown) => e);
      expect(error).toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
      expect((error as { getStatus(): number }).getStatus()).toBe(404);
    });
  });
});
