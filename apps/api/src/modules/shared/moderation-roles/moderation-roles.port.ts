import type { ModerationRoleType } from './domain';

export const MODERATION_ROLES_PORT = Symbol('MODERATION_ROLES_PORT');

export interface ModerationRolesPort {
  findRole(userId: string): Promise<ModerationRoleType | null>;
}
