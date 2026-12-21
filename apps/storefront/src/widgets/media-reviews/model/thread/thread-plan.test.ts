import fc from 'fast-check';
import type { ReviewReply } from '@/shared/api';
import type { ReplyBranch } from './reply-thread';
import { INITIAL_REPLIES_SHOWN, planThread } from './thread-plan';

const NOTHING: ReadonlySet<string> = new Set();

const reply = (id: string) =>
  ({ id, isDeleted: false, content: id, author: { username: id } }) as ReviewReply;

function thread(...answerCounts: number[]): ReplyBranch[] {
  return answerCounts.map((count, branch) => ({
    reply: reply(`r${branch}`),
    answers: Array.from({ length: count }, (_, answer) => reply(`r${branch}-${answer}`)),
  }));
}

const plan = (branches: ReplyBranch[], options: Partial<Parameters<typeof planThread>[1]> = {}) =>
  planThread(branches, {
    budget: INITIAL_REPLIES_SHOWN,
    openBranches: NOTHING,
    pinned: NOTHING,
    ...options,
  });

const shape = ({ branches, hidden }: ReturnType<typeof planThread>) => ({
  answers: branches.map((branch) => branch.answers.length),
  hiddenAnswers: branches.map((branch) => branch.hiddenAnswers),
  hidden: hidden.length,
});

describe('planThread', () => {
  it('shows a thread of seven in full', () => {
    expect(shape(plan(thread(2, 0, 0, 1)))).toEqual({
      answers: [2, 0, 0, 1],
      hiddenAnswers: [0, 0, 0, 0],
      hidden: 0,
    });
  });

  it('shows whole branches until about five replies, then hides the rest', () => {
    expect(shape(plan(thread(2, 1, 0, 0, 2)))).toEqual({
      answers: [2, 1],
      hiddenAnswers: [0, 0],
      hidden: 5,
    });
  });

  it('previews two answers of a long branch', () => {
    expect(shape(plan(thread(4)))).toEqual({ answers: [4], hiddenAnswers: [0], hidden: 0 });
    expect(shape(plan(thread(5)))).toEqual({ answers: [2], hiddenAnswers: [3], hidden: 0 });
    expect(shape(plan(thread(5), { openBranches: new Set(['r0']) }))).toEqual({
      answers: [5],
      hiddenAnswers: [0],
      hidden: 0,
    });
  });

  it('opens whatever hides a pinned reply', () => {
    const big = thread(0, 0, 0, 0, 0, 0, 8, 0, 0, 0);

    expect(shape(plan(big, { pinned: new Set(['r6-7']) }))).toEqual({
      answers: [0, 0, 0, 0, 0, 0, 8],
      hiddenAnswers: [0, 0, 0, 0, 0, 0, 0],
      hidden: 3,
    });
  });

  it('never loses a reply, never hides one or two, and always shows pinned ones', () => {
    const threads = fc.array(fc.nat(9), { maxLength: 15 }).map((counts) => thread(...counts));
    fc.assert(
      fc.property(threads, fc.nat(200), (branches, pick) => {
        const all = branches.flatMap((branch) => [branch.reply, ...branch.answers]);
        const pinned = new Set(all.length > 0 ? [all[pick % all.length]!.id] : []);
        const result = plan(branches, { pinned });
        const shown = result.branches.flatMap((branch) => [branch.reply, ...branch.answers]);
        const hiddenInBranches = result.branches.map((branch) => branch.hiddenAnswers);
        const hiddenGroups = [...hiddenInBranches, result.hidden.length];

        expect(shown.length + hiddenGroups.reduce((sum, count) => sum + count, 0)).toBe(all.length);
        expect(hiddenGroups.some((count) => count === 1 || count === 2)).toBe(false);
        expect([...pinned].every((id) => shown.some((item) => item.id === id))).toBe(true);
      }),
    );
  });
});
