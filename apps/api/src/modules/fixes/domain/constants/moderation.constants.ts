export const ModerationRole = { MODERATOR: 'moderator', ADMIN: 'admin' } as const;
export type ModerationRoleType = (typeof ModerationRole)[keyof typeof ModerationRole];

export const ModerationAction = {
  SUBMIT_FIX: 'submit_fix',
  PUBLISH_DIRECTLY: 'publish_directly',
  REVIEW: 'review',
  MANAGE_MODERATORS: 'manage_moderators',
} as const;
export type ModerationActionType = (typeof ModerationAction)[keyof typeof ModerationAction];
