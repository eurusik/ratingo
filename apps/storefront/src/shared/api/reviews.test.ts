import { apiDelete, apiGet, apiGetOrNull, apiPut } from '@ratingo/web-core/api';
import { reviewsApi, type ReactionTarget, type Review } from './reviews';

jest.mock('@ratingo/web-core/api', () => ({
  apiGet: jest.fn(),
  apiGetOrNull: jest.fn(),
  apiPost: jest.fn(),
  apiPatch: jest.fn(),
  apiPut: jest.fn(),
  apiDelete: jest.fn(),
}));

describe('reviewsApi.getMine', () => {
  it('reads a missing review as null without asking for details', async () => {
    jest.mocked(apiGetOrNull).mockResolvedValue(null);

    await expect(reviewsApi.getMine('dune-id')).resolves.toBeNull();
    expect(apiGetOrNull).toHaveBeenCalledWith('me/reviews/media/dune-id');
    expect(apiGet).not.toHaveBeenCalled();
  });

  it('loads the full review when the viewer has one', async () => {
    const review = { id: 'mine' } as Review;
    jest.mocked(apiGetOrNull).mockResolvedValue({ id: 'mine' });
    jest.mocked(apiGet).mockResolvedValue(review);

    await expect(reviewsApi.getMine('dune-id')).resolves.toBe(review);
    expect(apiGet).toHaveBeenCalledWith('reviews/mine');
  });
});

describe('reviewsApi reactions', () => {
  const targets: [ReactionTarget, string][] = [
    [{ type: 'review', id: 'r1' }, 'reviews/r1'],
    [{ type: 'reply', id: 'a1' }, 'reviews/replies/a1'],
  ];

  it.each(targets)('reacts to %j and takes the reaction back', async (target, path) => {
    await reviewsApi.react(target, 'fire');
    expect(apiPut).toHaveBeenLastCalledWith(`me/${path}/reaction`, { reaction: 'fire' });

    await reviewsApi.unreact(target, 'fire');
    expect(apiDelete).toHaveBeenLastCalledWith(`me/${path}/reaction`, {
      searchParams: { reaction: 'fire' },
    });
  });

  it.each(targets)(
    'lists who reacted to %j with only the filters that are set',
    async (target, path) => {
      await reviewsApi.listReactors(target);
      expect(apiGet).toHaveBeenLastCalledWith(`${path}/reactions`, { searchParams: { limit: 30 } });

      await reviewsApi.listReactors(target, { reaction: 'wow', cursor: 'next' });
      expect(apiGet).toHaveBeenLastCalledWith(`${path}/reactions`, {
        searchParams: { limit: 30, reaction: 'wow', cursor: 'next' },
      });
    },
  );
});
