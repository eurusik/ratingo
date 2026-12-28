export const OverrideState = {
  ACTIVE: 'active',
  RELEASED: 'released',
  DETACHED: 'detached',
  ARCHIVED: 'archived',
} as const;
export type OverrideStateType = (typeof OverrideState)[keyof typeof OverrideState];

export const RevisionOrigin = {
  DIRECT: 'direct',
  REVERT: 'revert',
  RELOCATE: 'relocate',
  DETACH: 'detach',
  REATTACH: 'reattach',
} as const;
export type RevisionOriginType = (typeof RevisionOrigin)[keyof typeof RevisionOrigin];

export const ValueOrigin = { SOURCE: 'source', OVERRIDE: 'override' } as const;
export type ValueOriginType = (typeof ValueOrigin)[keyof typeof ValueOrigin];

export const DetachReason = {
  TARGET_GONE: 'target_gone',
  ANCHOR_MISMATCH: 'anchor_mismatch',
  ANCHOR_SUSPECT: 'anchor_suspect',
  ANCHOR_CONFLICT: 'anchor_conflict',
} as const;
export type DetachReasonType = (typeof DetachReason)[keyof typeof DetachReason];

export const AnchorVerdict = {
  MATCH: 'match',
  WEAK_MATCH: 'weak_match',
  MISMATCH: 'mismatch',
  SUSPECT: 'suspect',
  GONE: 'gone',
} as const;
export type AnchorVerdictType = (typeof AnchorVerdict)[keyof typeof AnchorVerdict];
