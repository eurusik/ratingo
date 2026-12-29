import type { ModerationRoleType } from '@/modules/shared/moderation-roles/domain';

export interface TeamMember {
  id: string;
  username: string;
  avatarUrl: string | null;
  isProfilePublic: boolean;
  role: ModerationRoleType;
  changesCount: number;
}
