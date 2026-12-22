import { ApiProperty } from '@nestjs/swagger';

import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

import { IsNotReservedUsername } from '../validators/not-reserved-username.validator';
import {
  USERNAME_MAX_LENGTH,
  USERNAME_MESSAGE,
  USERNAME_REGEX,
} from '../validators/username.constants';

/**
 * Payload for updating user profile.
 */
export class UpdateProfileDto {
  /**
   * New username.
   */
  @ApiProperty({ example: 'ratingo_fan', required: false })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(USERNAME_MAX_LENGTH)
  @Matches(USERNAME_REGEX, { message: USERNAME_MESSAGE })
  @IsNotReservedUsername()
  username?: string;

  /**
   * Avatar URL.
   */
  @ApiProperty({ type: String, example: 'https://cdn.example.com/avatar.png', required: false })
  @IsOptional()
  @IsUrl()
  avatarUrl?: string | null;

  @ApiProperty({
    type: String,
    example: 'Люблю фільми жахів та наукову фантастику',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  bio?: string | null;

  @ApiProperty({ type: String, example: 'Kyiv, Ukraine', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  location?: string | null;

  @ApiProperty({ type: String, example: 'https://instagram.com/myprofile', required: false })
  @IsOptional()
  @IsString()
  website?: string | null;

  @ApiProperty({ example: 'uk', required: false })
  @IsOptional()
  @IsString()
  preferredLanguage?: string;

  @ApiProperty({ example: 'UA', required: false })
  @IsOptional()
  @IsString()
  preferredRegion?: string;

  @ApiProperty({ example: true, required: false })
  @IsOptional()
  @IsBoolean()
  isProfilePublic?: boolean;

  @ApiProperty({ example: false, required: false })
  @IsOptional()
  @IsBoolean()
  showWatchHistory?: boolean;

  @ApiProperty({ example: true, required: false })
  @IsOptional()
  @IsBoolean()
  showRatings?: boolean;

  @ApiProperty({ example: true, required: false })
  @IsOptional()
  @IsBoolean()
  allowFollowers?: boolean;

  /**
   * Whether to auto-subscribe to new_season/new_episode notifications
   * when the user starts watching a show.
   */
  @ApiProperty({ example: true, required: false })
  @IsOptional()
  @IsBoolean()
  autoSubscribeOnWatch?: boolean;

  @ApiProperty({
    example: true,
    required: false,
    description: 'Notify when someone replies to your review or to you in a thread',
  })
  @IsOptional()
  @IsBoolean()
  notifyDiscussions?: boolean;

  @ApiProperty({
    example: true,
    required: false,
    description: 'Show in the notification center when someone reacts to your review or reply',
  })
  @IsOptional()
  @IsBoolean()
  notifyReactions?: boolean;
}
