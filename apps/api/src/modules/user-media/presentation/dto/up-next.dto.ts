import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

import { AIRED_FROM_DESCRIPTION } from '@/modules/shared/episode-airing';
import {
  UP_NEXT_DEFAULT_LIMIT,
  UP_NEXT_MAX_LIMIT,
} from '@/modules/user-media/domain/constants/up-next.constants';

import { ActiveRewatchDto } from './active-rewatch.dto';
import { MeUserMediaSummaryDto } from './me-lists.dto';

export class UpNextQueryDto {
  @ApiPropertyOptional({ default: UP_NEXT_DEFAULT_LIMIT, minimum: 1, maximum: UP_NEXT_MAX_LIMIT })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(UP_NEXT_MAX_LIMIT)
  @Type(() => Number)
  limit: number = UP_NEXT_DEFAULT_LIMIT;
}

export class UpNextEpisodeDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'integer', example: 2 })
  season!: number;

  @ApiProperty({ type: 'integer', example: 5 })
  episode!: number;

  @ApiProperty({ type: Date })
  airDate!: Date;

  @ApiProperty({
    type: Date,
    description: AIRED_FROM_DESCRIPTION,
  })
  airedFrom!: Date;
}

export class UpNextItemDto {
  @ApiProperty({ type: MeUserMediaSummaryDto })
  mediaSummary!: MeUserMediaSummaryDto;

  @ApiProperty({ type: UpNextEpisodeDto, description: 'Next episode in order, already aired' })
  episode!: UpNextEpisodeDto;

  @ApiProperty({ description: 'Aired in the last 7 days and after the last watch' })
  isNew!: boolean;

  @ApiProperty({
    type: 'integer',
    minimum: 1,
    description:
      'Aired unwatched episodes from this one onward, skipped earlier ones excluded; 1 means this is the latest aired episode',
  })
  remainingAired!: number;

  @ApiProperty({
    type: Date,
    nullable: true,
    description: 'Air date of the first episode that has not aired yet',
  })
  nextAirDate!: Date | null;

  @ApiProperty({ description: 'The episode is the last one of its season' })
  isSeasonFinale!: boolean;

  @ApiProperty({ type: Date, nullable: true })
  lastWatchedAt!: Date | null;

  @ApiProperty({
    type: ActiveRewatchDto,
    nullable: true,
    description: 'The rewatch this episode belongs to, null for a first watch',
  })
  rewatch!: ActiveRewatchDto | null;
}

export class UpNextResponseDto {
  @ApiProperty({ type: UpNextItemDto, isArray: true })
  data!: UpNextItemDto[];

  @ApiProperty({ type: 'integer', minimum: 0, description: 'All shows with an aired next episode' })
  total!: number;
}
