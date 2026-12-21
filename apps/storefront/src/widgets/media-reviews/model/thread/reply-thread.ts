import type { ReplyDraft, ReviewReply } from '@/shared/api';

export interface ReplyBranch {
  reply: ReviewReply;
  answers: ReviewReply[];
}

export type LiveReply = ReviewReply & {
  author: NonNullable<ReviewReply['author']>;
  content: string;
};

export function isLiveReply(reply: ReviewReply): reply is LiveReply {
  return !reply.isDeleted && reply.author !== null && reply.content !== null;
}

function rootIdOf(reply: ReviewReply, byId: ReadonlyMap<string, ReviewReply>): string {
  const seen = new Set<string>();
  let current = reply;
  while (current.parentReplyId && !seen.has(current.id)) {
    seen.add(current.id);
    const parent = byId.get(current.parentReplyId);
    if (!parent) break;
    current = parent;
  }
  return current.id;
}

export function toReplyThread(replies: readonly ReviewReply[]): ReplyBranch[] {
  const byId = new Map(replies.map((reply) => [reply.id, reply]));
  const branches = new Map<string, ReplyBranch>();

  for (const reply of replies) {
    const rootId = rootIdOf(reply, byId);
    const root = byId.get(rootId) ?? reply;
    const branch = branches.get(rootId) ?? { reply: root, answers: [] };
    if (reply.id !== rootId) branch.answers.push(reply);
    branches.set(rootId, branch);
  }

  return [...branches.values()];
}

export function withoutReplies(
  branches: readonly ReplyBranch[],
  removed: ReadonlySet<string>,
): ReplyBranch[] {
  if (removed.size === 0) return [...branches];
  return branches.flatMap(({ reply, answers }) => {
    const left = answers.filter((answer) => !removed.has(answer.id));
    if (!removed.has(reply.id) && !reply.isDeleted) return [{ reply, answers: left }];
    if (left.length === 0) return [];
    return [{ reply: { ...reply, isDeleted: true, author: null, content: null }, answers: left }];
  });
}

export interface ReplyTarget {
  replyId: string;
  branchId: string;
  username: string;
}

interface ReplyInput {
  content: string;
  hasSpoiler: boolean;
}

export function replyDraftFor(input: ReplyInput, target: ReplyTarget | null): ReplyDraft {
  if (!target) return input;
  return { ...input, parentReplyId: target.branchId, replyToUsername: target.username };
}
