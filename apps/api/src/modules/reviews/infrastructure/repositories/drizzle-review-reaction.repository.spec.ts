import * as schema from '@/database/schema';

import { DrizzleReviewReactionRepository } from './drizzle-review-reaction.repository';

function chain(result: unknown) {
  const node: Record<string, unknown> = {};
  for (const method of [
    'from',
    'where',
    'groupBy',
    'orderBy',
    'for',
    'set',
    'values',
    'onConflictDoNothing',
  ]) {
    node[method] = jest.fn(() => node);
  }
  node.returning = jest.fn(() => node);
  node.then = (resolve: (value: unknown) => void) => resolve(result);
  return node;
}

function fakeTx(options: { locked: boolean; counts?: unknown[]; reactors?: number }) {
  const selects = [chain(options.locked ? [{ id: 'target-1' }] : []), chain(options.counts ?? [])];
  return {
    select: jest.fn(() => selects.shift()),
    insert: jest.fn(() => chain(undefined)),
    delete: jest.fn(() => chain(undefined)),
    update: jest.fn(() => chain([{ reactorsCount: options.reactors ?? 0 }])),
  };
}

function fakeDb(tx: ReturnType<typeof fakeTx>) {
  return {
    transaction: jest.fn(async (callback: (t: typeof tx) => unknown) => callback(tx)),
    select: jest.fn(),
  };
}

describe('DrizzleReviewReactionRepository', () => {
  it('adds a reply reaction to the reply table and returns the recount', async () => {
    const tx = fakeTx({
      locked: true,
      counts: [
        { reaction: 'laugh', count: 2 },
        { reaction: 'heart', count: 1 },
      ],
      reactors: 2,
    });
    const repo = new DrizzleReviewReactionRepository(fakeDb(tx) as never);

    const summary = await repo.add({ kind: 'reply', id: 'reply-1' }, 'user-1', 'laugh');

    expect(tx.insert).toHaveBeenCalledWith(schema.reviewReplyReactions);
    expect(tx.update).toHaveBeenCalledWith(schema.reviewReplies);
    expect(summary).toEqual({
      counts: { heart: 1, laugh: 2, wow: 0, sad: 0, fire: 0, think: 0 },
      reactorsCount: 2,
    });
  });

  it('adds a review reaction to the review table', async () => {
    const tx = fakeTx({ locked: true });
    await new DrizzleReviewReactionRepository(fakeDb(tx) as never).add(
      { kind: 'review', id: 'review-1' },
      'user-1',
      'heart',
    );

    expect(tx.insert).toHaveBeenCalledWith(schema.reviewReactions);
    expect(tx.update).toHaveBeenCalledWith(schema.reviews);
  });

  it('refuses a missing or deleted target before writing anything', async () => {
    const tx = fakeTx({ locked: false });
    const repo = new DrizzleReviewReactionRepository(fakeDb(tx) as never);

    await expect(
      repo.remove({ kind: 'review', id: 'gone' }, 'user-1', 'heart'),
    ).rejects.toMatchObject({ code: 'REVIEW_NOT_FOUND' });
    expect(tx.delete).not.toHaveBeenCalled();
    expect(tx.update).not.toHaveBeenCalled();
  });

  it('skips the database for empty id lists', async () => {
    const db = fakeDb(fakeTx({ locked: true }));
    const repo = new DrizzleReviewReactionRepository(db as never);

    await expect(repo.summariesFor('review', [])).resolves.toEqual(new Map());
    await expect(repo.mineFor('reply', 'user-1', [])).resolves.toEqual(new Map());
    expect(db.select).not.toHaveBeenCalled();
  });
});
