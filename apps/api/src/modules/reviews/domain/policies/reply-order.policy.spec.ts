import { orderReplyThread } from './reply-order.policy';

interface TestReply {
  id: string;
  parentReplyId: string | null;
  reactorsCount: number;
  isDeleted: boolean;
  createdAt: Date;
}

function reply(
  id: string,
  minute: number,
  reactorsCount = 0,
  parentReplyId: string | null = null,
  isDeleted = false,
): TestReply {
  const createdAt = { getTime: (): number => minute * 60_000 } as Date;
  return { id, parentReplyId, reactorsCount, isDeleted, createdAt };
}

describe('orderReplyThread', () => {
  const replies = [
    reply('a', 1, 1),
    reply('a1', 5, 9, 'a'),
    reply('b', 2, 4),
    reply('b2', 7, 0, 'b'),
    reply('b1', 6, 3, 'b'),
    reply('c', 3, 4),
  ];

  it('keeps roots oldest first with children under each root', () => {
    expect(orderReplyThread(replies, 'oldest').map((r) => r.id)).toEqual([
      'a',
      'a1',
      'b',
      'b1',
      'b2',
      'c',
    ]);
  });

  it('sorts only roots by people reacted, ties oldest first, children stay oldest first', () => {
    expect(orderReplyThread(replies, 'most_reacted').map((r) => r.id)).toEqual([
      'b',
      'b1',
      'b2',
      'c',
      'a',
      'a1',
    ]);
  });

  it('ranks a deleted root as unreacted and keeps its branch under it', () => {
    const thread = [
      reply('gone', 1, 9, null, true),
      reply('gone1', 4, 0, 'gone'),
      reply('d', 2, 1),
    ];

    expect(orderReplyThread(thread, 'most_reacted').map((r) => r.id)).toEqual([
      'd',
      'gone',
      'gone1',
    ]);
    expect(orderReplyThread(thread, 'oldest').map((r) => r.id)).toEqual(['gone', 'gone1', 'd']);
  });

  it('treats a reply with a missing parent as a root', () => {
    const orphaned = [reply('x', 2, 0, 'gone'), reply('y', 1)];
    expect(orderReplyThread(orphaned, 'oldest').map((r) => r.id)).toEqual(['y', 'x']);
  });

  it('returns an empty list for no replies', () => {
    expect(orderReplyThread([], 'most_reacted')).toEqual([]);
  });
});
