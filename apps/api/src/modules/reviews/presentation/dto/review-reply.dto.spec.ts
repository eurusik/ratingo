import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { REVIEW_LIMITS } from '@/modules/reviews/domain/constants/review.constants';

import { CreateReviewDto } from './create-review.dto';
import { CreateReplyDto, ReplyListQueryDto } from './review-reply.dto';
import { ReactorsQueryDto } from './review-reaction.dto';

function errorsOf<T extends object>(cls: new () => T, plain: Record<string, unknown>): string[] {
  const dto = plainToInstance(cls, plain, { enableImplicitConversion: true });
  return validateSync(dto, { whitelist: true, forbidNonWhitelisted: true }).map(
    (error) => error.property,
  );
}

describe('reply length', () => {
  it('allows replies up to 1000 characters, separately from reviews', () => {
    expect(REVIEW_LIMITS.MAX_REPLY_LENGTH).toBe(1000);
    expect(REVIEW_LIMITS.MAX_CONTENT_LENGTH).toBe(280);
  });

  it('accepts a reply of exactly 1000 characters', () => {
    expect(errorsOf(CreateReplyDto, { content: 'a'.repeat(1000) })).toEqual([]);
  });

  it('rejects a reply of 1001 characters', () => {
    expect(errorsOf(CreateReplyDto, { content: 'a'.repeat(1001) })).toEqual(['content']);
  });

  it('rejects an empty reply', () => {
    expect(errorsOf(CreateReplyDto, { content: '' })).toEqual(['content']);
  });

  it('keeps reviews at 280 characters', () => {
    const review = {
      mediaItemId: '123e4567-e89b-12d3-a456-426614174000',
      rating: 80,
    };
    expect(errorsOf(CreateReviewDto, { ...review, content: 'a'.repeat(280) })).toEqual([]);
    expect(errorsOf(CreateReviewDto, { ...review, content: 'a'.repeat(281) })).toEqual(['content']);
  });

  it('takes an optional spoiler flag', () => {
    expect(errorsOf(CreateReplyDto, { content: 'hi', hasSpoiler: true })).toEqual([]);
    expect(errorsOf(CreateReplyDto, { content: 'hi' })).toEqual([]);
  });
});

describe('ReplyListQueryDto', () => {
  it('accepts the two reply sorts only', () => {
    expect(errorsOf(ReplyListQueryDto, { sort: 'oldest' })).toEqual([]);
    expect(errorsOf(ReplyListQueryDto, { sort: 'most_reacted' })).toEqual([]);
    expect(errorsOf(ReplyListQueryDto, { sort: 'newest' })).toEqual(['sort']);
  });
});

describe('ReactorsQueryDto', () => {
  it('bounds the page size and checks the reaction kind', () => {
    expect(errorsOf(ReactorsQueryDto, { reaction: 'laugh', limit: '50' })).toEqual([]);
    expect(errorsOf(ReactorsQueryDto, { limit: '51' })).toEqual(['limit']);
    expect(errorsOf(ReactorsQueryDto, { reaction: 'dislike' })).toEqual(['reaction']);
  });
});
