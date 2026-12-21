import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import {
  IsBoolean,
  IsIn,
  IsString,
  IsUUID,
  IsOptional,
  MinLength,
  MaxLength,
} from 'class-validator';

import { TrimString } from '@/common/dtos/trim-string.transform';
import {
  REACTION_TYPE_VALUES,
  REPLY_SORT,
  REPLY_SORT_VALUES,
  REVIEW_LIMITS,
  type ReactionType,
  type ReplySort,
} from '@/modules/reviews/domain/constants/review.constants';

import { AuthorProgressDto, SpoilerLevelDto } from './author-progress.dto';
import { ReactionCountsDto } from './review-reaction.dto';

export class ReplyListQueryDto {
  @ApiPropertyOptional({
    enum: REPLY_SORT_VALUES,
    default: REPLY_SORT.OLDEST,
    description: 'Order of root replies; children always stay oldest first',
  })
  @IsOptional()
  @IsIn(REPLY_SORT_VALUES)
  sort?: ReplySort;
}

/**
 * DTO for creating a reply to a review.
 */
export class CreateReplyDto {
  @ApiProperty({
    description: 'Reply content',
    minLength: 1,
    maxLength: REVIEW_LIMITS.MAX_REPLY_LENGTH,
  })
  @TrimString()
  @IsString()
  @MinLength(1)
  @MaxLength(REVIEW_LIMITS.MAX_REPLY_LENGTH)
  content!: string;

  @ApiPropertyOptional({ description: 'The reply contains a spoiler; false when omitted' })
  @IsOptional()
  @IsBoolean()
  hasSpoiler?: boolean;

  @ApiPropertyOptional({ description: 'Parent reply ID for nested replies', format: 'uuid' })
  @IsOptional()
  @IsUUID()
  parentReplyId?: string;

  @ApiPropertyOptional({ description: 'Username of the person being replied to' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  replyToUsername?: string;
}

/**
 * Author info in reply response.
 */
export class ReplyAuthorDto {
  @ApiProperty({ description: 'Author UUID' })
  id!: string;

  @ApiProperty({ description: 'Author username' })
  username!: string;

  @ApiProperty({ type: String, nullable: true, description: 'Author avatar URL' })
  avatarUrl!: string | null;

  @ApiProperty({ description: 'Whether author profile is public' })
  isProfilePublic!: boolean;
}

/**
 * Response DTO for a reply.
 */
export class ReplyResponseDto {
  @ApiProperty({ description: 'Reply UUID' })
  id!: string;

  @ApiProperty({ description: 'Review UUID this reply belongs to' })
  reviewId!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Parent reply UUID for nested replies',
  })
  parentReplyId!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Username of the person being replied to',
  })
  replyToUsername!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Reply content; null for a deleted reply kept for its live replies',
  })
  content!: string | null;

  @ApiProperty({
    type: ReplyAuthorDto,
    nullable: true,
    description: 'Reply author info; null for a deleted reply kept for its live replies',
  })
  author!: ReplyAuthorDto | null;

  @ApiProperty({ example: false })
  hasSpoiler!: boolean;

  @ApiProperty({
    example: false,
    description:
      'A deleted reply shown only because it still has live replies: no content, author, reactions or progress, and it takes no reactions or replies',
  })
  isDeleted!: boolean;

  @ApiProperty({ type: ReactionCountsDto })
  reactions!: ReactionCountsDto;

  @ApiProperty({ type: Number, example: 3, description: 'Distinct people who reacted' })
  reactorsCount!: number;

  @ApiProperty({
    enum: REACTION_TYPE_VALUES,
    isArray: true,
    description: "The viewer's reactions, empty for guests",
  })
  myReactions!: ReactionType[];

  @ApiProperty({
    type: AuthorProgressDto,
    nullable: true,
    description: 'Author progress when writing; null if unknown or hidden by the author',
  })
  authorProgress!: AuthorProgressDto | null;

  @ApiProperty({
    type: SpoilerLevelDto,
    nullable: true,
    description: 'Null when the reply has no spoiler',
  })
  spoiler!: SpoilerLevelDto | null;

  @ApiProperty({ description: 'When reply was created' })
  createdAt!: Date;

  @ApiProperty({ description: 'When reply was last updated' })
  updatedAt!: Date;
}

/**
 * Response DTO for reply mutation (create).
 */
export class ReplyMutationResponseDto {
  @ApiProperty({ description: 'Reply UUID' })
  id!: string;

  @ApiProperty({ description: 'Review UUID' })
  reviewId!: string;

  @ApiProperty({ type: String, nullable: true, description: 'Parent reply UUID' })
  parentReplyId!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Username of the person being replied to',
  })
  replyToUsername!: string | null;

  @ApiProperty({ description: 'Reply content' })
  content!: string;

  @ApiProperty({ example: false })
  hasSpoiler!: boolean;

  @ApiProperty({ description: 'When reply was created' })
  createdAt!: Date;

  @ApiProperty({ description: 'When reply was last updated' })
  updatedAt!: Date;
}
