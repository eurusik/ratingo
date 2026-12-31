export const MAX_SHOWN_TRAILERS = 6;
export const MAX_TRAILER_NAME_LENGTH = 150;

export const TrailerAction = { ADD: 'add', EDIT: 'edit', HIDE: 'hide', SHOW: 'show' } as const;
export type TrailerActionType = (typeof TrailerAction)[keyof typeof TrailerAction];

export const TrailerStatus = { NEW: 'new', SHOWN: 'shown', HIDDEN: 'hidden' } as const;
export type TrailerStatusType = (typeof TrailerStatus)[keyof typeof TrailerStatus];

export const TrailerChangeKind = {
  ADDED: 'added',
  EDITED: 'edited',
  HIDDEN: 'hidden',
  SHOWN: 'shown',
  RETURNED: 'returned',
} as const;
export type TrailerChangeKindType = (typeof TrailerChangeKind)[keyof typeof TrailerChangeKind];
