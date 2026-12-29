import type { TeamMember } from '../entities/team-member.entity';

export interface TeamCandidate {
  id: string;
  isAdmin: boolean;
}

export interface ModeratorGrant {
  userId: string;
  grantedBy: string;
  now: Date;
}

export interface ITeamRepository {
  list(): Promise<TeamMember[]>;
  findCandidate(username: string): Promise<TeamCandidate | null>;
  grantModerator(grant: ModeratorGrant): Promise<boolean>;
  revokeModerator(userId: string): Promise<boolean>;
}

export const TEAM_REPOSITORY = Symbol('TEAM_REPOSITORY');
