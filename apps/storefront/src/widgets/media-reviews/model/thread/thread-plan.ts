import type { ReviewReply } from '@/shared/api';
import { isLiveReply, type LiveReply, type ReplyBranch } from './reply-thread';

export const INITIAL_REPLIES_SHOWN = 5;
export const MORE_REPLIES_STEP = 20;

const ANSWERS_PREVIEW = 2;
const SMALLEST_HIDDEN_GROUP = 3;

export interface PlannedBranch extends ReplyBranch {
  hiddenAnswers: number;
}

export interface ThreadPlan {
  branches: PlannedBranch[];
  hidden: LiveReply[];
}

interface ThreadPlanOptions {
  budget: number;
  openBranches: ReadonlySet<string>;
  pinned: ReadonlySet<string>;
}

function planBranch(
  { reply, answers }: ReplyBranch,
  { openBranches, pinned }: ThreadPlanOptions,
): PlannedBranch {
  const hidden = answers.slice(ANSWERS_PREVIEW);
  const isOpen =
    openBranches.has(reply.id) ||
    hidden.length < SMALLEST_HIDDEN_GROUP ||
    hidden.some((answer) => pinned.has(answer.id));
  return isOpen
    ? { reply, answers, hiddenAnswers: 0 }
    : { reply, answers: answers.slice(0, ANSWERS_PREVIEW), hiddenAnswers: hidden.length };
}

function repliesOf({ reply, answers }: ReplyBranch): ReviewReply[] {
  return [reply, ...answers];
}

function shownBranchCount(
  planned: readonly PlannedBranch[],
  { budget, pinned }: ThreadPlanOptions,
): number {
  let shown = 0;
  let count = 0;
  while (count < planned.length && shown < budget) {
    shown += repliesOf(planned[count]!).length;
    count += 1;
  }
  const lastPinned = planned.findLastIndex((branch) =>
    repliesOf(branch).some((reply) => pinned.has(reply.id)),
  );
  return Math.max(count, lastPinned + 1);
}

export function planThread(
  branches: readonly ReplyBranch[],
  options: ThreadPlanOptions,
): ThreadPlan {
  const planned = branches.map((branch) => planBranch(branch, options));
  const count = shownBranchCount(planned, options);
  const hidden = branches.slice(count).flatMap(repliesOf).filter(isLiveReply);
  return hidden.length < SMALLEST_HIDDEN_GROUP
    ? { branches: planned, hidden: [] }
    : { branches: planned.slice(0, count), hidden };
}
