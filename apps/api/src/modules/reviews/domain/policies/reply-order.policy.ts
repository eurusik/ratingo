import { REPLY_SORT, type ReplySort } from '../constants/review.constants';

interface OrderableReply {
  id: string;
  parentReplyId: string | null;
  reactorsCount: number;
  createdAt: Date;
}

function byOldest(a: OrderableReply, b: OrderableReply): number {
  return a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id);
}

function byMostReacted(a: OrderableReply, b: OrderableReply): number {
  return b.reactorsCount - a.reactorsCount || byOldest(a, b);
}

/**
 * Orders a review's replies as a flat list: root replies by `sort`, each
 * followed by its children oldest first. A reply whose parent is not in the
 * list (deleted) is treated as a root.
 */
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
