import { emptyReactionCounts } from '../domain/entities/review-reaction.entity';

import type { ReviewReactionsService } from './review-reactions.service';
import { ReviewVotesService } from './review-votes.service';

describe('ReviewVotesService', () => {
  const liked = {
    counts: { ...emptyReactionCounts(), heart: 3 },
    reactorsCount: 3,
    mine: ['heart'],
  };
  const cleared = { counts: { ...emptyReactionCounts(), heart: 2 }, reactorsCount: 2, mine: [] };

  let reactions: { react: jest.Mock; unreact: jest.Mock; stateOf: jest.Mock };
  let service: ReviewVotesService;

  beforeEach(() => {
    reactions = {
      react: jest.fn().mockResolvedValue(liked),
      unreact: jest.fn().mockResolvedValue(cleared),
      stateOf: jest.fn().mockResolvedValue(liked),
    };
    service = new ReviewVotesService(reactions as unknown as ReviewReactionsService);
  });

  it('maps a like to the heart reaction', async () => {
    await expect(service.vote('voter', 'review-1', 'like')).resolves.toEqual({
      action: 'added',
      currentVote: 'like',
      state: liked,
    });
    expect(reactions.react).toHaveBeenCalledWith(
      'voter',
      { kind: 'review', id: 'review-1' },
      'heart',
    );
  });

  it('accepts a dislike without changing any reaction and reports the real vote', async () => {
    await expect(service.vote('voter', 'review-1', 'dislike')).resolves.toEqual({
      action: 'unchanged',
      currentVote: 'like',
      state: liked,
    });
    expect(reactions.react).not.toHaveBeenCalled();
    expect(reactions.unreact).not.toHaveBeenCalled();
    expect(reactions.stateOf).toHaveBeenCalledWith({ kind: 'review', id: 'review-1' }, 'voter');

    reactions.stateOf.mockResolvedValue(cleared);
    await expect(service.vote('voter', 'review-1', 'dislike')).resolves.toMatchObject({
      currentVote: null,
    });
  });

  it('removes the heart on unvote', async () => {
    await expect(service.unvote('voter', 'review-1')).resolves.toMatchObject({
      action: 'removed',
      currentVote: null,
    });
    expect(reactions.unreact).toHaveBeenCalledWith(
      'voter',
      { kind: 'review', id: 'review-1' },
      'heart',
    );
  });

  it('passes errors from reactions through (missing review, own review)', async () => {
    reactions.react.mockRejectedValue(new Error('forbidden'));
    await expect(service.vote('author', 'review-1', 'like')).rejects.toThrow('forbidden');
  });
});
