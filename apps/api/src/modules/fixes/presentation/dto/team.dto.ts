import { ApiProperty } from '@nestjs/swagger';

import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

import { TrimString } from '@/common/dtos/trim-string.transform';
import { ModerationRole, type ModerationRoleType } from '@/modules/shared/moderation-roles/domain';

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
  @ApiProperty({ maxLength: MAX_USERNAME_LENGTH, example: 'taras_v' })
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_USERNAME_LENGTH)
  username!: string;
}
