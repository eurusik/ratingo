export const ModerationRole = { MODERATOR: 'moderator', ADMIN: 'admin' } as const;
export type ModerationRoleType = (typeof ModerationRole)[keyof typeof ModerationRole];
