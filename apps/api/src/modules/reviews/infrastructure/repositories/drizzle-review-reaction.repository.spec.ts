import * as schema from '@/database/schema';

import type { ReviewReactorsQuery } from '../queries/review-reactors.query';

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

function fakeDb(tx: ReturnType<typeof fakeTx>, selects: unknown[] = []) {
  return {
    transaction: jest.fn(async (callback: (t: typeof tx) => unknown) => callback(tx)),
    select: jest.fn(() => chain(selects.shift() ?? [])),
  };
}

const noQuery = { execute: jest.fn() } as unknown as ReviewReactorsQuery;

describe('DrizzleReviewReactionRepository', () => {
  it('adds a reply reaction to the reply table and returns the recount', async () => {
    const tx = fakeTx({
      locked: true,
      counts: [
        { targetId: 'reply-1', reaction: 'laugh', count: 2 },
        { targetId: 'reply-1', reaction: 'heart', count: 1 },
      ],
      reactors: 2,
    });
    const repo = new DrizzleReviewReactionRepository(fakeDb(tx) as never, noQuery);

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
    await new DrizzleReviewReactionRepository(fakeDb(tx) as never, noQuery).add(
      { kind: 'review', id: 'review-1' },
      'user-1',
      'heart',
    );

    expect(tx.insert).toHaveBeenCalledWith(schema.reviewReactions);
    expect(tx.update).toHaveBeenCalledWith(schema.reviews);
  });

  it('refuses a missing or deleted target before writing anything', async () => {
    const tx = fakeTx({ locked: false });
    const repo = new DrizzleReviewReactionRepository(fakeDb(tx) as never, noQuery);

    await expect(
      repo.remove({ kind: 'review', id: 'gone' }, 'user-1', 'heart'),
    ).rejects.toMatchObject({ code: 'REVIEW_NOT_FOUND' });
    expect(tx.delete).not.toHaveBeenCalled();
    expect(tx.update).not.toHaveBeenCalled();
  });

  it('answers the stored reactors count with per-kind counts', async () => {
    const db = fakeDb(fakeTx({ locked: true }), [
      [{ targetId: 'review-1', reaction: 'fire', count: 2 }],
      [
        { targetId: 'review-1', reactorsCount: 2 },
        { targetId: 'review-2', reactorsCount: 0 },
      ],
    ]);
    const summaries = await new DrizzleReviewReactionRepository(db as never, noQuery).summariesFor(
      'review',
      ['review-1', 'review-2'],
    );

    expect(summaries).toEqual(
      new Map([
        [
          'review-1',
          {
            counts: { heart: 0, laugh: 0, wow: 0, sad: 0, fire: 2, think: 0 },
            reactorsCount: 2,
          },
        ],
      ]),
    );
  });

  it('skips the database for empty id lists', async () => {
    const db = fakeDb(fakeTx({ locked: true }));
    const repo = new DrizzleReviewReactionRepository(db as never, noQuery);

    await expect(repo.summariesFor('review', [])).resolves.toEqual(new Map());
    await expect(repo.mineFor('reply', 'user-1', [])).resolves.toEqual(new Map());
    expect(db.select).not.toHaveBeenCalled();
  });

  it('answers a not-found target the same way when removing a reaction', async () => {
    const tx = fakeTx({ locked: false });
    await expect(
      new DrizzleReviewReactionRepository(fakeDb(tx) as never, noQuery).remove(
        { kind: 'reply', id: 'gone' },
        'user-1',
        'sad',
      ),
    ).rejects.toMatchObject({ code: 'REPLY_NOT_FOUND' });
  });

  it('merges per-kind counts with the people page from the query object', async () => {
    const slice = { hiddenCount: 2, data: [], nextCursor: null };
    const query = { execute: jest.fn().mockResolvedValue(slice) };
    const db = fakeDb(fakeTx({ locked: true }), [
      [
        { targetId: 'review-1', reaction: 'wow', count: 3 },
        { targetId: 'review-1', reaction: 'nope', count: 9 },
      ],
    ]);
    const repo = new DrizzleReviewReactionRepository(
      db as never,
      query as unknown as ReviewReactorsQuery,
    );

    await expect(
      repo.listReactors({ kind: 'review', id: 'review-1' }, { limit: 5 }),
    ).resolves.toEqual({
      counts: { heart: 0, laugh: 0, wow: 3, sad: 0, fire: 0, think: 0 },
      ...slice,
    });
    expect(query.execute).toHaveBeenCalledWith({ kind: 'review', id: 'review-1' }, { limit: 5 });
  });
});
