import { ApiProperty } from '@nestjs/swagger';

import {
  REACTION_TYPE_VALUES,
  type ReactionType,
  type VoteType,
} from '@/modules/reviews/domain/constants/review.constants';

import { AuthorProgressDto, SpoilerLevelDto } from './author-progress.dto';
import { ReactionCountsDto } from './review-reaction.dto';

/**
 * Author information in review response.
 */
export class ReviewAuthorDto {
  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000' })
  id: string;

  @ApiProperty({ example: 'user123' })
  username: string;

  @ApiProperty({
    type: String,
    example: 'https://example.com/avatar.jpg',
    nullable: true,
  })
  avatarUrl: string | null;

  @ApiProperty({
    example: true,
    description: 'Whether the author shows their ratings publicly',
  })
  showRatings: boolean;

  @ApiProperty({
    example: true,
    description: 'Whether the author profile is public',
  })
  isProfilePublic: boolean;
}

/**
 * Response DTO for a single review.
 */
export class ReviewResponseDto {
  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000' })
  id: string;

  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000' })
  mediaItemId: string;

  @ApiProperty({ example: 'Чудовий фільм! Візуальні ефекти на висоті.' })
  content: string;

  @ApiProperty({
    type: Number,
    example: 85,
    nullable: true,
    description: 'Rating 0-100, null if author has showRatings=false',
  })
  rating: number | null;

  @ApiProperty({ example: false })
  hasSpoiler: boolean;

  @ApiProperty({ example: 42, deprecated: true, description: 'Heart reactions (legacy likes)' })
  likesCount: number;

  @ApiProperty({ example: 0, deprecated: true, description: 'Always 0, dislikes are gone' })
  dislikesCount: number;

  @ApiProperty({ example: 5 })
  repliesCount: number;

  @ApiProperty({ type: ReactionCountsDto })
  reactions: ReactionCountsDto;

  @ApiProperty({ type: Number, example: 7, description: 'Distinct people who reacted' })
  reactorsCount: number;

  @ApiProperty({
    enum: REACTION_TYPE_VALUES,
    isArray: true,
    description: "The viewer's reactions, empty for guests",
  })
  myReactions: ReactionType[];

  @ApiProperty({
    example: false,
    description: 'The viewer muted reply notifications for this thread; false for guests',
  })
  threadMuted: boolean;

  @ApiProperty({
    type: AuthorProgressDto,
    nullable: true,
    description: 'Author progress when writing; null if unknown or hidden by the author',
  })
  authorProgress: AuthorProgressDto | null;

  @ApiProperty({
    type: SpoilerLevelDto,
    nullable: true,
    description: 'Null when the review has no spoiler',
  })
  spoiler: SpoilerLevelDto | null;

  @ApiProperty({ example: '2024-01-15T10:30:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: '2024-01-15T10:30:00.000Z' })
  updatedAt: Date;

  @ApiProperty({ type: ReviewAuthorDto })
  author: ReviewAuthorDto;

  @ApiProperty({
    type: String,
    example: 'like',
    nullable: true,
    deprecated: true,
    description: "'like' when the viewer gave a heart; legacy field",
  })
  currentUserVote: VoteType | null;
}

/**
 * Response DTO for review list with pagination.
 */
export class ReviewListResponseDto {
  @ApiProperty({ type: [ReviewResponseDto] })
  data: ReviewResponseDto[];

  @ApiProperty({
    example: { total: 100, limit: 20, offset: 0 },
  })
  meta: {
    total: number;
    limit: number;
    offset: number;
  };
}

/**
 * Response DTO for review creation/update.
 */
export class ReviewMutationResponseDto {
  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000' })
  id: string;

  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000' })
  mediaItemId: string;

  @ApiProperty({ example: 'Чудовий фільм!' })
  content: string;

  @ApiProperty({ example: 85 })
  rating: number;

  @ApiProperty({ example: false })
  hasSpoiler: boolean;

  @ApiProperty({ example: '2024-01-15T10:30:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: '2024-01-15T10:30:00.000Z' })
  updatedAt: Date;
}
