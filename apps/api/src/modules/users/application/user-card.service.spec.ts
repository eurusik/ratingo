import type { IMediaProgressReader } from '@/modules/user-media/public';

import type { User } from '../domain/entities/user.entity';

import { UserCardService } from './user-card.service';
import type { UsersService } from './users.service';

describe('UserCardService', () => {
  const joinedAt = new Date('2026-03-01T00:00:00Z');
  const user = {
    id: 'user-1',
    username: 'marta',
    avatarUrl: 'https://img.example/marta.jpg',
    isProfilePublic: true,
    showWatchHistory: true,
    showRatings: true,
    role: 'user',
    createdAt: joinedAt,
  } as unknown as User;

  let usersService: { getById: jest.Mock };
  let progressReader: jest.Mocked<IMediaProgressReader>;
  let service: UserCardService;

  beforeEach(() => {
    usersService = { getById: jest.fn().mockResolvedValue(user) };
    progressReader = {
      countTracked: jest.fn().mockResolvedValue({ shows: 12, movies: 30 }),
      getProgress: jest
        .fn()
        .mockResolvedValue({ kind: 'show', season: 2, episode: 8, finished: false }),
    };
    service = new UserCardService(usersService as unknown as UsersService, progressReader);
  });

  it('builds the card with counts and progress on the asked title', async () => {
    await expect(service.getCard('user-1', null, 'media-1')).resolves.toEqual({
      id: 'user-1',
      username: 'marta',
      avatarUrl: 'https://img.example/marta.jpg',
      joinedAt,
      tracked: { shows: 12, movies: 30 },
      progressHere: { kind: 'show', season: 2, episode: 8, finished: false },
    });
    expect(progressReader.getProgress).toHaveBeenCalledWith('user-1', 'media-1');
  });

  it('skips the title progress when no title is asked for', async () => {
    const card = await service.getCard('user-1', null);

    expect(card?.progressHere).toBeNull();
    expect(progressReader.getProgress).not.toHaveBeenCalled();
  });

  it('returns null for a missing user', async () => {
    usersService.getById.mockResolvedValue(null);
    await expect(service.getCard('nope', null)).resolves.toBeNull();
  });

  it('returns null for a private profile seen by someone else', async () => {
    usersService.getById.mockResolvedValue({ ...user, isProfilePublic: false });
    await expect(service.getCard('user-1', { id: 'viewer' })).resolves.toBeNull();
  });

  it('shows a private profile to its owner', async () => {
    usersService.getById.mockResolvedValue({ ...user, isProfilePublic: false });
    await expect(service.getCard('user-1', { id: 'user-1' })).resolves.toMatchObject({
      tracked: { shows: 12, movies: 30 },
    });
  });

  it('hides counts and progress when the watch history is hidden', async () => {
    usersService.getById.mockResolvedValue({ ...user, showWatchHistory: false });

    await expect(service.getCard('user-1', { id: 'viewer' }, 'media-1')).resolves.toMatchObject({
      username: 'marta',
      tracked: null,
      progressHere: null,
    });
    expect(progressReader.countTracked).not.toHaveBeenCalled();
    expect(progressReader.getProgress).not.toHaveBeenCalled();
  });
});
