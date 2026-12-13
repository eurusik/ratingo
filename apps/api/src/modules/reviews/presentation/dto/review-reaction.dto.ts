import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

import {
  REACTION_TYPE,
  REACTION_TYPE_VALUES,
  REACTORS_PAGE,
  type ReactionType,
} from '@/modules/reviews/domain/constants/review.constants';

/**
 * Body for adding a reaction.
 */
export class ReactionRequestDto {
  @ApiProperty({ enum: REACTION_TYPE_VALUES, example: REACTION_TYPE.HEART })
  @IsIn(REACTION_TYPE_VALUES)
  reaction!: ReactionType;
}

/**
 * Query for removing a reaction.
 */
export class RemoveReactionQueryDto {
  @ApiProperty({ enum: REACTION_TYPE_VALUES, example: REACTION_TYPE.HEART })
  @IsIn(REACTION_TYPE_VALUES)
  reaction!: ReactionType;
}

/**
 * People per reaction kind. Every kind is present.
 */
export class ReactionCountsDto {
  @ApiProperty({ type: Number, example: 4 })
  heart!: number;

  @ApiProperty({ type: Number, example: 1 })
  laugh!: number;

  @ApiProperty({ type: Number, example: 0 })
  wow!: number;

  @ApiProperty({ type: Number, example: 0 })
  sad!: number;

  @ApiProperty({ type: Number, example: 2 })
  fire!: number;

  @ApiProperty({ type: Number, example: 0 })
  think!: number;
}

/**
 * Reaction state of one review or reply.
 */
export class ReactionStateResponseDto {
  @ApiProperty({ type: ReactionCountsDto })
  reactions!: ReactionCountsDto;

  @ApiProperty({ type: Number, example: 5, description: 'Distinct people who reacted' })
  reactorsCount!: number;

  @ApiProperty({
    enum: REACTION_TYPE_VALUES,
    isArray: true,
    example: [REACTION_TYPE.HEART],
    description: "The viewer's reactions, empty for guests",
  })
  myReactions!: ReactionType[];
}

/**
 * Query for the "who reacted" list.
 */
export class ReactorsQueryDto {
  @ApiPropertyOptional({
    enum: REACTION_TYPE_VALUES,
    description: 'Only people with this reaction; omit for everyone',
  })
  @IsOptional()
  @IsIn(REACTION_TYPE_VALUES)
  reaction?: ReactionType;

  @ApiPropertyOptional({ description: 'nextCursor from the previous page' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;

  @ApiPropertyOptional({
    default: REACTORS_PAGE.DEFAULT_LIMIT,
    minimum: 1,
    maximum: REACTORS_PAGE.MAX_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(REACTORS_PAGE.MAX_LIMIT)
  limit?: number;
}

export class ReactorUserDto {
  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000' })
  id!: string;

  @ApiProperty({ example: 'marta' })
  username!: string;

  @ApiProperty({ type: String, nullable: true, example: null })
  avatarUrl!: string | null;
}

export class ReactorDto {
  @ApiProperty({ type: ReactorUserDto })
  user!: ReactorUserDto;

  @ApiProperty({ enum: REACTION_TYPE_VALUES, isArray: true, example: [REACTION_TYPE.LAUGH] })
  reactions!: ReactionType[];

  @ApiProperty({ example: '2026-12-13T10:30:00.000Z' })
  reactedAt!: Date;
}

/**
 * Page of the "who reacted" list. People with private profiles are counted
 * in hiddenCount and never listed.
 */
export class ReactorsPageResponseDto {
  @ApiProperty({ type: ReactionCountsDto })
  counts!: ReactionCountsDto;

  @ApiProperty({
    type: Number,
    example: 1,
    description: 'Reactors with private profiles, not listed',
  })
  hiddenCount!: number;

  @ApiProperty({ type: [ReactorDto] })
  data!: ReactorDto[];

  @ApiProperty({ type: String, nullable: true, description: 'Pass as cursor for the next page' })
  nextCursor!: string | null;
}
