import { ErrorCode } from '@/common/enums/error-code.enum';

import { emptyReactionCounts } from '../domain/entities/review-reaction.entity';
import type { IDiscussionNotifierPort } from '../domain/ports/discussion-notifier.port';
import type { IReviewReactionRepository } from '../domain/repositories/review-reaction.repository.interface';
import type { IReviewReplyRepository } from '../domain/repositories/review-reply.repository.interface';
import type { IReviewRepository } from '../domain/repositories/review.repository.interface';

import { ReviewReactionsService } from './review-reactions.service';

describe('ReviewReactionsService', () => {
  const summary = { counts: { ...emptyReactionCounts(), fire: 2 }, reactorsCount: 2 };
  const review = { id: 'review-1', userId: 'author', isDeleted: false };
  const reply = { id: 'reply-1', reviewId: 'review-1', userId: 'replier', isDeleted: false };

  let reactionRepo: jest.Mocked<IReviewReactionRepository>;
  let reviewRepo: { findById: jest.Mock };
  let replyRepo: { findById: jest.Mock };
  let discussionNotifier: jest.Mocked<IDiscussionNotifierPort>;
  let service: ReviewReactionsService;

  beforeEach(() => {
    reactionRepo = {
      add: jest.fn().mockResolvedValue(summary),
      remove: jest.fn().mockResolvedValue(summary),
      summariesFor: jest.fn().mockResolvedValue(new Map()),
      mineFor: jest.fn().mockResolvedValue(new Map([['review-1', ['fire']]])),
      listReactors: jest.fn(),
    };
    reviewRepo = { findById: jest.fn().mockResolvedValue(review) };
    replyRepo = { findById: jest.fn().mockResolvedValue(reply) };
    discussionNotifier = {
      replyCreated: jest.fn(),
      reactionAdded: jest.fn().mockResolvedValue(undefined),
    };
    service = new ReviewReactionsService(
      reactionRepo,
      reviewRepo as unknown as IReviewRepository,
      replyRepo as unknown as IReviewReplyRepository,
      discussionNotifier,
    );
  });

  describe('react', () => {
    it('adds the reaction and returns counts with the viewer reactions', async () => {
      await expect(
        service.react('viewer', { kind: 'review', id: 'review-1' }, 'fire'),
      ).resolves.toEqual({ ...summary, mine: ['fire'] });
      expect(reactionRepo.add).toHaveBeenCalledWith(
        { kind: 'review', id: 'review-1' },
        'viewer',
        'fire',
      );
    });

    it('asks to notify the author once the reaction is saved', async () => {
      await service.react('viewer', { kind: 'reply', id: 'reply-1' }, 'fire');

      expect(discussionNotifier.reactionAdded).toHaveBeenCalledWith(
        { kind: 'reply', id: 'reply-1' },
        'viewer',
      );
      expect(reactionRepo.add.mock.invocationCallOrder[0]).toBeLessThan(
        discussionNotifier.reactionAdded.mock.invocationCallOrder[0],
      );
    });

    it('keeps the reaction when the notification cannot be queued', async () => {
      discussionNotifier.reactionAdded.mockRejectedValue(new Error('redis is down'));

      await expect(
        service.react('viewer', { kind: 'review', id: 'review-1' }, 'fire'),
      ).resolves.toEqual({ ...summary, mine: ['fire'] });
    });

    it('answers without waiting for a queue that never replies', async () => {
      discussionNotifier.reactionAdded.mockReturnValue(new Promise(() => undefined));

      await expect(
        service.react('viewer', { kind: 'review', id: 'review-1' }, 'fire'),
      ).resolves.toEqual({ ...summary, mine: ['fire'] });
    });

    it('asks for no notification when a reaction is removed', async () => {
      await service.unreact('viewer', { kind: 'review', id: 'review-1' }, 'fire');

      expect(discussionNotifier.reactionAdded).not.toHaveBeenCalled();
    });

    it('refuses a reaction on your own review', async () => {
      await expect(
        service.react('author', { kind: 'review', id: 'review-1' }, 'heart'),
      ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });
      expect(reactionRepo.add).not.toHaveBeenCalled();
    });

    it('refuses a reaction on your own reply', async () => {
      await expect(
        service.react('replier', { kind: 'reply', id: 'reply-1' }, 'laugh'),
      ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });
      expect(reactionRepo.add).not.toHaveBeenCalled();
    });

    it('answers not found for a deleted reply', async () => {
      replyRepo.findById.mockResolvedValue({ ...reply, isDeleted: true });
      await expect(
        service.react('viewer', { kind: 'reply', id: 'reply-1' }, 'laugh'),
      ).rejects.toMatchObject({ code: ErrorCode.REPLY_NOT_FOUND });
    });

    it('answers not found for a reply under a deleted review', async () => {
      reviewRepo.findById.mockResolvedValue({ ...review, isDeleted: true });
      await expect(
        service.react('viewer', { kind: 'reply', id: 'reply-1' }, 'laugh'),
      ).rejects.toMatchObject({ code: ErrorCode.REPLY_NOT_FOUND });
      await expect(
        service.unreact('viewer', { kind: 'reply', id: 'reply-1' }, 'laugh'),
      ).rejects.toMatchObject({ code: ErrorCode.REPLY_NOT_FOUND });
      await expect(
        service.listReactors({ kind: 'reply', id: 'reply-1' }, { limit: 20 }),
      ).rejects.toMatchObject({ code: ErrorCode.REPLY_NOT_FOUND });
      expect(reactionRepo.add).not.toHaveBeenCalled();
      expect(reactionRepo.remove).not.toHaveBeenCalled();
    });

    it('answers not found for a missing review', async () => {
      reviewRepo.findById.mockResolvedValue(null);
      await expect(
        service.react('viewer', { kind: 'review', id: 'gone' }, 'laugh'),
      ).rejects.toMatchObject({ code: ErrorCode.REVIEW_NOT_FOUND });
    });
  });

  describe('unreact', () => {
    it('removes the reaction, also on your own content (nothing to remove there)', async () => {
      await service.unreact('author', { kind: 'review', id: 'review-1' }, 'heart');
      expect(reactionRepo.remove).toHaveBeenCalledWith(
        { kind: 'review', id: 'review-1' },
        'author',
        'heart',
      );
    });
  });

  describe('statesFor', () => {
    it('fills every id, with zero counts for targets nobody reacted to', async () => {
      reactionRepo.summariesFor.mockResolvedValue(new Map([['review-1', summary]]));

      const states = await service.statesFor('review', ['review-1', 'review-2'], 'viewer');

      expect(states.get('review-1')).toEqual({ ...summary, mine: ['fire'] });
      expect(states.get('review-2')).toEqual({
        counts: emptyReactionCounts(),
        reactorsCount: 0,
        mine: [],
      });
    });

    it('never looks up personal reactions for guests', async () => {
      const states = await service.statesFor('reply', ['reply-1'], null);

      expect(reactionRepo.mineFor).not.toHaveBeenCalled();
      expect(states.get('reply-1')?.mine).toEqual([]);
    });
  });

  describe('listReactors', () => {
    it('checks the target exists before listing', async () => {
      reviewRepo.findById.mockResolvedValue(null);
      await expect(
        service.listReactors({ kind: 'review', id: 'gone' }, { limit: 20 }),
      ).rejects.toMatchObject({ code: ErrorCode.REVIEW_NOT_FOUND });
      expect(reactionRepo.listReactors).not.toHaveBeenCalled();
    });
  });
});
