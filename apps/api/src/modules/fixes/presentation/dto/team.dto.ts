import { ApiProperty } from '@nestjs/swagger';

import { IsString, IsUUID, Length } from 'class-validator';

import { TrimString } from '@/common/dtos/trim-string.transform';
import { RoleAction, type RoleActionType } from '@/modules/fixes/domain/entities/role-event.entity';
import { ModerationRole, type ModerationRoleType } from '@/modules/shared/moderation-roles/domain';

const MIN_SEARCH_LENGTH = 2;
const MAX_USERNAME_LENGTH = 100;

export class TeamMemberDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  username!: string;

  @ApiProperty({ type: String, nullable: true })
  avatarUrl!: string | null;

  @ApiProperty({ description: 'False when the profile is private and has no card' })
  isProfilePublic!: boolean;

  @ApiProperty({ enum: Object.values(ModerationRole), enumName: 'ModerationRole' })
  role!: ModerationRoleType;

  @ApiProperty({ description: 'How many changes this person made, reverts included' })
  changesCount!: number;
}

export class TeamDto {
  @ApiProperty({ type: [TeamMemberDto] })
  members!: TeamMemberDto[];
}

export class AddModeratorRequestDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  userId!: string;
}

export class CandidatesQueryDto {
  @ApiProperty({
    description: 'A part of the name, in any letter case',
    minLength: MIN_SEARCH_LENGTH,
    maxLength: MAX_USERNAME_LENGTH,
  })
  @TrimString()
  @IsString()
  @Length(MIN_SEARCH_LENGTH, MAX_USERNAME_LENGTH)
  name!: string;
}

export class TeamCandidateDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  username!: string;

  @ApiProperty({ type: String, nullable: true })
  avatarUrl!: string | null;

  @ApiProperty({
    enum: Object.values(ModerationRole),
    enumName: 'ModerationRole',
    nullable: true,
    description: 'null when the person is not in the team yet',
  })
  role!: ModerationRoleType | null;

  @ApiProperty()
  registeredAt!: Date;

  @ApiProperty()
  reviewsCount!: number;
}

export class TeamCandidatesDto {
  @ApiProperty({ type: [TeamCandidateDto], description: 'The closest names first, 10 at most' })
  people!: TeamCandidateDto[];
}

export class RoleEventPersonDto {
  @ApiProperty()
  username!: string;
}

export class RoleEventDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: Object.values(RoleAction), enumName: 'RoleAction' })
  action!: RoleActionType;

  @ApiProperty({
    type: RoleEventPersonDto,
    nullable: true,
    description: 'Whose role changed, null when the account is deleted',
  })
  person!: RoleEventPersonDto | null;

  @ApiProperty({
    type: RoleEventPersonDto,
    nullable: true,
    description: 'Who changed the role, null when the account is deleted',
  })
  actor!: RoleEventPersonDto | null;

  @ApiProperty()
  createdAt!: Date;
}

export class RoleHistoryDto {
  @ApiProperty({ type: [RoleEventDto], description: 'The newest first, 30 at most' })
  events!: RoleEventDto[];
}
