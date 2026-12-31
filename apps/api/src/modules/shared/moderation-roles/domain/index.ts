export const ModerationRole = { MODERATOR: 'moderator', ADMIN: 'admin' } as const;
export type ModerationRoleType = (typeof ModerationRole)[keyof typeof ModerationRole];

interface ModeratorWelcome {
  grantedBy: string | null;
}

export interface ModerationAccess {
  role: ModerationRoleType | null;
  welcome: ModeratorWelcome | null;
  hasNews: boolean;
}
