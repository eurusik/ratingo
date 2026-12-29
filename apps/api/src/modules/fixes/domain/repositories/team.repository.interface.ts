import type { RoleEvent } from '../entities/role-event.entity';
import type { TeamCandidate } from '../entities/team-candidate.entity';
import type { TeamMember } from '../entities/team-member.entity';

export interface TeamAccount {
  isAdmin: boolean;
}

export interface ModeratorGrant {
  userId: string;
  grantedBy: string;
  now: Date;
}

export interface ModeratorRevocation {
  userId: string;
  revokedBy: string;
  now: Date;
}

export interface ITeamRepository {
  list(): Promise<TeamMember[]>;
  searchCandidates(name: string, limit: number): Promise<TeamCandidate[]>;
  listRoleEvents(limit: number): Promise<RoleEvent[]>;
  findAccount(userId: string): Promise<TeamAccount | null>;
  grantModerator(grant: ModeratorGrant): Promise<boolean>;
  revokeModerator(revocation: ModeratorRevocation): Promise<boolean>;
  markWelcomeSeen(userId: string, now: Date): Promise<void>;
}

export const TEAM_REPOSITORY = Symbol('TEAM_REPOSITORY');
