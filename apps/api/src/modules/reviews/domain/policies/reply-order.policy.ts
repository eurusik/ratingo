import { REPLY_SORT, type ReplySort } from '../constants/review.constants';

interface OrderableReply {
  id: string;
  parentReplyId: string | null;
  reactorsCount: number;
  isDeleted: boolean;
  createdAt: Date;
}

function rankOf(reply: OrderableReply): number {
  return reply.isDeleted ? 0 : reply.reactorsCount;
}

function byOldest(a: OrderableReply, b: OrderableReply): number {
  return a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id);
}

function byMostReacted(a: OrderableReply, b: OrderableReply): number {
  return rankOf(b) - rankOf(a) || byOldest(a, b);
}

export function orderReplyThread<T extends OrderableReply>(
  replies: readonly T[],
  sort: ReplySort,
): T[] {
  const ids = new Set(replies.map((reply) => reply.id));
  const roots: T[] = [];
  const children = new Map<string, T[]>();

  for (const reply of replies) {
    const parentId = reply.parentReplyId;
    if (parentId && ids.has(parentId)) {
      const siblings = children.get(parentId) ?? [];
      siblings.push(reply);
      children.set(parentId, siblings);
    } else {
      roots.push(reply);
    }
  }

  roots.sort(sort === REPLY_SORT.MOST_REACTED ? byMostReacted : byOldest);

  return roots.flatMap((root) => [root, ...(children.get(root.id) ?? []).sort(byOldest)]);
}
