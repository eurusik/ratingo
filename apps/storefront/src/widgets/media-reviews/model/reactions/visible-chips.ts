import { REACTIONS } from '@/entities/review';
import type { Reaction, ReactionState } from '@/shared/api';

export interface VisibleChips {
  shown: Reaction[];
  hiddenCount: number;
}

export function visibleChips(
  { reactions, myReactions }: Pick<ReactionState, 'reactions' | 'myReactions'>,
  limit: number,
): VisibleChips {
  const used = REACTIONS.filter((kind) => reactions[kind] > 0);
  const ranked = used.toSorted((a, b) => reactions[b] - reactions[a]);
  const mine = ranked.filter((kind) => myReactions.includes(kind));
  const others = ranked.filter((kind) => !myReactions.includes(kind));
  const kept = new Set([...mine, ...others.slice(0, Math.max(0, limit - mine.length))]);

  return {
    shown: used.filter((kind) => kept.has(kind)),
    hiddenCount: used.length - kept.size,
  };
}
