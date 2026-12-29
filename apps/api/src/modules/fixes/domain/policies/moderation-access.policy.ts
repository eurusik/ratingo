import { ModerationRole, type ModerationRoleType } from '@/modules/shared/moderation-roles/domain';

import { ModerationAction, type ModerationActionType } from '../constants/moderation.constants';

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
  appealAuthorId: string | null;
  decidedById: string | null;
  activeModeratorIds: readonly string[];
}

export function canAnswerAppeal(check: AppealAnswerCheck): boolean {
  const { responderId, appealAuthorId, decidedById, activeModeratorIds } = check;
  const candidates = activeModeratorIds.filter((id) => id !== appealAuthorId);
  if (!candidates.includes(responderId)) return false;
  return responderId !== decidedById || candidates.every((id) => id === decidedById);
}
