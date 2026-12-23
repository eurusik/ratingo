export const REACTION_TYPE = {
  HEART: 'heart',
  LAUGH: 'laugh',
  WOW: 'wow',
  SAD: 'sad',
  FIRE: 'fire',
  THINK: 'think',
} as const;

export type ReactionType = (typeof REACTION_TYPE)[keyof typeof REACTION_TYPE];
export const REACTION_TYPE_VALUES = Object.values(REACTION_TYPE);

export const REACTION_TARGET_KIND = {
  REVIEW: 'review',
  REPLY: 'reply',
} as const;

export type ReactionTargetKind = (typeof REACTION_TARGET_KIND)[keyof typeof REACTION_TARGET_KIND];

export interface ReactionTarget {
  kind: ReactionTargetKind;
  id: string;
}
