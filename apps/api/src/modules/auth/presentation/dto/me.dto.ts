import { ApiProperty } from '@nestjs/swagger';

import { ModerationRole, type ModerationRoleType } from '@/modules/shared/moderation-roles/domain';

class PrivacyDto {
  @ApiProperty({ example: true })
  isProfilePublic!: boolean;

  @ApiProperty({ example: false })
  showWatchHistory!: boolean;

  @ApiProperty({ example: true })
  showRatings!: boolean;

  @ApiProperty({ example: true })
  allowFollowers!: boolean;

  @ApiProperty({ example: true })
  autoSubscribeOnWatch!: boolean;

  @ApiProperty({ example: true })
  notifyDiscussions!: boolean;

  @ApiProperty({ example: true })
  notifyReactions!: boolean;
}

class ProfileDto {
  @ApiProperty({ type: String, example: 'Люблю жахи та sci-fi', nullable: true })
  bio!: string | null;

  @ApiProperty({ type: String, example: 'Kyiv', nullable: true })
  location!: string | null;

  @ApiProperty({ type: String, example: 'https://instagram.com/me', nullable: true })
  website!: string | null;

  @ApiProperty({ type: String, example: 'uk', nullable: true })
  preferredLanguage!: string | null;

  @ApiProperty({ type: String, example: 'UA', nullable: true })
  preferredRegion!: string | null;

  @ApiProperty({ type: PrivacyDto })
  privacy!: PrivacyDto;
}

class StatsDto {
  @ApiProperty({ example: 24 })
  moviesRated!: number;

  @ApiProperty({ example: 10 })
  showsRated!: number;

  @ApiProperty({ example: 42 })
  watchlistCount!: number;
}

class ModeratorWelcomeDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Name of the admin who gave the role, null when the account is deleted',
  })
  grantedBy!: string | null;
}

class ModerationAccessDto {
  @ApiProperty({
    enum: Object.values(ModerationRole),
    enumName: 'ModerationRole',
    nullable: true,
    description: 'null when the person does not moderate',
  })
  role!: ModerationRoleType | null;

  @ApiProperty({
    type: ModeratorWelcomeDto,
    nullable: true,
    description: 'Filled only for a moderator who has not seen the welcome yet',
  })
  welcome!: ModeratorWelcomeDto | null;

  @ApiProperty({
    example: false,
    description: 'A moderator who knows the section has not seen yet what was added to it',
  })
  hasNews!: boolean;
}

export class MeDto {
  @ApiProperty({ example: '6bd54e62-bac3-49dd-a0d4-05efd7761700' })
  id!: string;

  @ApiProperty({ example: 'user@example.com' })
  email!: string;

  @ApiProperty({ example: 'ratingo_fan' })
  username!: string;

  @ApiProperty({
    type: String,
    example: 'https://cdn.ratingo/avatar.png',
    nullable: true,
  })
  avatarUrl!: string | null;

  @ApiProperty({ example: 'user', enum: ['user', 'admin'] })
  role!: 'user' | 'admin';

  @ApiProperty({ type: ModerationAccessDto })
  moderation!: ModerationAccessDto;

  @ApiProperty({ type: ProfileDto })
  profile!: ProfileDto;

  @ApiProperty({
    description: 'Whether the user has a password set (false for OAuth-only accounts)',
  })
  hasPassword!: boolean;

  @ApiProperty({
    description: 'List of linked OAuth provider names',
    example: ['google'],
    type: [String],
  })
  linkedProviders!: string[];

  @ApiProperty({ type: StatsDto })
  stats!: StatsDto;
}
