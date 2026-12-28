import {
  ModerationAction,
  ModerationRole,
  type ModerationActionType,
  type ModerationRoleType,
} from '../constants/moderation.constants';

const ACTION_ROLES: Readonly<Record<ModerationActionType, readonly (ModerationRoleType | null)[]>> =
  {
    [ModerationAction.SUBMIT_FIX]: [null, ModerationRole.MODERATOR, ModerationRole.ADMIN],
    [ModerationAction.PUBLISH_DIRECTLY]: [ModerationRole.MODERATOR, ModerationRole.ADMIN],
    [ModerationAction.REVIEW]: [ModerationRole.MODERATOR, ModerationRole.ADMIN],
    [ModerationAction.MANAGE_MODERATORS]: [ModerationRole.ADMIN],
  };

export function canModerate(
  role: ModerationRoleType | null,
  action: ModerationActionType,
): boolean {
  return ACTION_ROLES[action].includes(role);
}

export interface AppealAnswerCheck {
  responderId: string;
  decidedById: string | null;
  activeModeratorIds: readonly string[];
}

export function canAnswerAppeal(check: AppealAnswerCheck): boolean {
  if (!check.activeModeratorIds.includes(check.responderId)) return false;
  return check.responderId !== check.decidedById || isOnlyModerator(check);
}

function isOnlyModerator({ responderId, activeModeratorIds }: AppealAnswerCheck): boolean {
  return activeModeratorIds.every((id) => id === responderId);
}
