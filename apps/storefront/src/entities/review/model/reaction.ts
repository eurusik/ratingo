import type { Reaction, ReactionState } from '@/shared/api';

export const REACTIONS = [
  'heart',
  'laugh',
  'wow',
  'sad',
  'fire',
  'think',
] as const satisfies readonly Reaction[];

export function isReaction(value: unknown): value is Reaction {
  return REACTIONS.some((reaction) => reaction === value);
}

export function withReaction<Target extends ReactionState>(
  target: Target,
  reaction: Reaction,
  isOn: boolean,
): Target {
  if (target.myReactions.includes(reaction) === isOn) return target;
  const myReactions = isOn
    ? [...target.myReactions, reaction]
    : target.myReactions.filter((mine) => mine !== reaction);
  const isFirstOrLast = isOn ? target.myReactions.length === 0 : myReactions.length === 0;
  const change = isOn ? 1 : -1;

  return {
    ...target,
    myReactions,
    reactions: {
      ...target.reactions,
      [reaction]: Math.max(0, target.reactions[reaction] + change),
    },
    reactorsCount: Math.max(0, target.reactorsCount + (isFirstOrLast ? change : 0)),
  };
}
