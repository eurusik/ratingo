import type { ModerationRoleType } from '@/modules/shared/moderation-roles/domain';

export interface TeamCandidate {
  id: string;
  username: string;
  avatarUrl: string | null;
  role: ModerationRoleType | null;
  registeredAt: Date;
  reviewsCount: number;
}
