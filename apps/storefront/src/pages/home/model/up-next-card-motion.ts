import type { SettleAction } from './use-up-next-cards';
import type { ShownCard } from './up-next-cards';

export const REVEAL_MS = 620;

const COLLAPSE_MS = 520;
const SHAKE_MS = 400;
const REOPEN_MS = 520;

export type CheckLook = 'idle' | 'marked' | 'failed';

export type SlotMotion = 'leaving' | 'returning' | 'entering';

interface PendingSettle {
  type: SettleAction['type'];
  afterMs: number;
}

export function pendingSettleOf({ state, isReturning }: ShownCard): PendingSettle | null {
  if (state?.phase === 'leaving') return { type: 'collapsed', afterMs: COLLAPSE_MS };
  if (state?.phase === 'failed') return { type: 'failShown', afterMs: SHAKE_MS };
  if (isReturning) return { type: 'returned', afterMs: REOPEN_MS };
  return null;
}

export function checkLookOf({ state }: ShownCard): CheckLook {
  if (state?.phase === 'failed') return 'failed';
  if (state?.phase === 'locked') return 'marked';
  if (state?.phase === 'leaving' && state.outcome) return 'marked';
  return 'idle';
}

export function slotMotionOf(
  { state, isReturning }: ShownCard,
  isEntering: boolean,
): SlotMotion | null {
  if (state?.phase === 'leaving') return 'leaving';
  if (isReturning) return 'returning';
  return isEntering ? 'entering' : null;
}
