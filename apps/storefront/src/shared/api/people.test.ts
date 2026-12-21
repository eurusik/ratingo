import { apiDelete, apiGet, apiPut } from '@ratingo/web-core/api';
import { CLIENT_IP_HEADER, VISITOR_KIND, VISITOR_KIND_HEADER } from '@ratingo/web-core/visitor';
import { peopleApi } from './people';

jest.mock('@ratingo/web-core/api', () => ({
  apiGet: jest.fn(),
  apiPut: jest.fn(),
  apiDelete: jest.fn(),
  isNotFoundError: jest.fn(async (error: unknown) => (error as { status?: number }).status === 404),
}));

describe('peopleApi.getPerson', () => {
  it('asks for the person by TMDB id without a cache by default', async () => {
    jest.mocked(apiGet).mockResolvedValue({ tmdbId: 137427 });

    await peopleApi.getPerson(137427);

    expect(apiGet).toHaveBeenCalledWith('people/137427', {});
  });

  it('lets the server revalidate the cached person', async () => {
    jest.mocked(apiGet).mockResolvedValue({ tmdbId: 137427 });

    await peopleApi.getPerson(137427, { cache: { revalidateSeconds: 300 } });

    expect(apiGet).toHaveBeenCalledWith(
      'people/137427',
      expect.objectContaining({ next: { revalidate: 300 } }),
    );
  });

  it('sends no visitor headers when nothing is known about the visitor', async () => {
    jest.mocked(apiGet).mockResolvedValue({ tmdbId: 137427 });

    await peopleApi.getPerson(137427, {
      cache: { revalidateSeconds: 0 },
      visitor: { kind: VISITOR_KIND.HUMAN, clientIp: null },
    });

    expect(jest.mocked(apiGet).mock.lastCall?.[1]).not.toHaveProperty('headers');
  });

  it('tells the API the address of a person', async () => {
    jest.mocked(apiGet).mockResolvedValue({ tmdbId: 137427 });

    await peopleApi.getPerson(137427, {
      visitor: { kind: VISITOR_KIND.HUMAN, clientIp: '35.209.221.99' },
    });

    expect(apiGet).toHaveBeenLastCalledWith('people/137427', {
      headers: { [CLIENT_IP_HEADER]: '35.209.221.99' },
    });
  });

  it.each([
    VISITOR_KIND.SEARCH,
    VISITOR_KIND.AI_SEARCH,
    VISITOR_KIND.AI_TRAINING,
    VISITOR_KIND.OTHER_BOT,
  ])('tells the API the visitor is %s and where it comes from', async (kind) => {
    jest.mocked(apiGet).mockResolvedValue({ tmdbId: 137427 });

    await peopleApi.getPerson(137427, { visitor: { kind, clientIp: '2001:db8::1' } });

    expect(apiGet).toHaveBeenLastCalledWith('people/137427', {
      headers: { [VISITOR_KIND_HEADER]: kind, [CLIENT_IP_HEADER]: '2001:db8::1' },
    });
  });
});

describe('peopleApi.getCredits', () => {
  it('sends only the filters that are set', async () => {
    jest.mocked(apiGet).mockResolvedValue({ group: 'directing', data: [], meta: {} });

    await peopleApi.getCredits(137427, {
      group: 'directing',
      type: undefined,
      upcoming: false,
      sort: 'top',
      limit: 24,
      offset: 24,
    });

    expect(apiGet).toHaveBeenCalledWith('people/137427/credits', {
      searchParams: { group: 'directing', upcoming: false, sort: 'top', limit: 24, offset: 24 },
    });
  });
});

describe('peopleApi.follow', () => {
  it('keeps the chosen roles when none are given', async () => {
    jest.mocked(apiPut).mockResolvedValue({ isFollowing: true, notifyGroups: null });

    await peopleApi.follow(137427);

    expect(apiPut).toHaveBeenCalledWith('me/people/137427/follow', {});
  });

  it('replaces the roles with the given ones', async () => {
    jest.mocked(apiPut).mockResolvedValue({ isFollowing: true, notifyGroups: ['directing'] });

    await peopleApi.follow(137427, ['directing']);

    expect(apiPut).toHaveBeenCalledWith('me/people/137427/follow', {
      notifyGroups: ['directing'],
    });
  });

  it('asks for every role with null', async () => {
    jest.mocked(apiPut).mockResolvedValue({ isFollowing: true, notifyGroups: null });

    await peopleApi.follow(137427, null);

    expect(apiPut).toHaveBeenCalledWith('me/people/137427/follow', { notifyGroups: null });
  });
});

describe('peopleApi.getFollow', () => {
  it('reads the follow of one person', async () => {
    const follow = { tmdbId: 137427, followedAt: '2026-12-01T10:00:00.000Z', notifyGroups: null };
    jest.mocked(apiGet).mockResolvedValue(follow);

    await expect(peopleApi.getFollow(137427)).resolves.toBe(follow);
    expect(apiGet).toHaveBeenCalledWith('me/people/137427/follow');
  });

  it('reads a person the viewer does not follow as null', async () => {
    jest.mocked(apiGet).mockRejectedValue({ status: 404 });

    await expect(peopleApi.getFollow(137427)).resolves.toBeNull();
  });

  it('passes other failures on', async () => {
    jest.mocked(apiGet).mockRejectedValue({ status: 500 });

    await expect(peopleApi.getFollow(137427)).rejects.toEqual({ status: 500 });
  });
});

describe('peopleApi.unfollow', () => {
  it('deletes the follow', async () => {
    jest.mocked(apiDelete).mockResolvedValue({ isFollowing: false });

    await peopleApi.unfollow(137427);

    expect(apiDelete).toHaveBeenCalledWith('me/people/137427/follow');
  });
});

describe('peopleApi.getFollowedIds', () => {
  it('returns the bare TMDB ids', async () => {
    jest.mocked(apiGet).mockResolvedValue({ tmdbIds: [137427, 287] });

    await expect(peopleApi.getFollowedIds()).resolves.toEqual([137427, 287]);
    expect(apiGet).toHaveBeenCalledWith('me/people/ids');
  });
});

describe('peopleApi per-user lists', () => {
  it('pages the followed people and their upcoming titles', async () => {
    jest.mocked(apiGet).mockResolvedValue({ data: [], meta: {} });

    await peopleApi.listFollowed({ limit: 20, offset: 40 });
    await peopleApi.getUpcoming({ limit: 10, offset: 0 });
    await peopleApi.getProgress(137427);

    expect(apiGet).toHaveBeenCalledWith('me/people', { searchParams: { limit: 20, offset: 40 } });
    expect(apiGet).toHaveBeenCalledWith('me/people/upcoming', {
      searchParams: { limit: 10, offset: 0 },
    });
    expect(apiGet).toHaveBeenCalledWith('me/people/137427/progress');
  });
});
