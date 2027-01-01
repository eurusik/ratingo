export const StillChangeKind = { HIDDEN: 'hidden', RETURNED: 'returned' } as const;
export type StillChangeKindType = (typeof StillChangeKind)[keyof typeof StillChangeKind];

export const HIDDEN_STILL = 'hidden' as const;
