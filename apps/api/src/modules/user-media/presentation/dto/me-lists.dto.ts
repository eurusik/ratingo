import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { IsEnum, IsIn, IsOptional } from 'class-validator';

import { OffsetPaginationMetaDto, OffsetPaginationQueryDto, TitleSearchQuery } from '@/common/dtos';
import { ImageDto } from '@/common/dtos/image.dto';
import { MediaType } from '@/common/enums/media-type.enum';
import { CardMetaDto } from '@/modules/shared/cards';
import { AIRED_FROM_DESCRIPTION } from '@/modules/shared/episode-airing';
import { type UserListCounts } from '@/modules/user-media/domain/entities/user-list-counts.entity';
import {
  USER_MEDIA_HISTORY_STATES,
  type UserMediaHistoryState,
} from '@/modules/user-media/domain/entities/user-media-state.entity';
import {
  USER_MEDIA_LIST_SORT,
  type UserMediaListSort,
} from '@/modules/user-media/domain/repositories/user-media-state.repository.interface';

import { UserMediaStateDto } from './user-media-state.dto';

/**
 * Aggregated episode progress summary for shows.
 */
export class ProgressSummaryDto {
  @ApiProperty({ description: 'Number of watched episodes', example: 5 })
  watched!: number;

  @ApiProperty({ description: 'Total number of episodes', example: 10 })
  total!: number;
}

/**
 * Continue point for shows (next episode to watch).
 */
export class LibraryContinuePointDto {
  @ApiProperty({ description: 'Season number to continue from', example: 2 })
  season!: number;

  @ApiProperty({ description: 'Episode number to continue from', example: 5 })
  episode!: number;

  @ApiProperty({ type: String, format: 'uuid', description: 'Next episode to watch' })
  episodeId!: string;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'UTC air date of that episode',
  })
  airDate!: string | null;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: AIRED_FROM_DESCRIPTION,
  })
  airedFrom!: string | null;
}

const ME_USER_MEDIA_LIST_SORT_VALUES = Object.values(USER_MEDIA_LIST_SORT);

/**
 * Query DTO for owner-only media lists.
 */
export class MeUserMediaListQueryDto extends OffsetPaginationQueryDto {
  /**
   * Defines sorting for the list.
   */
  @ApiPropertyOptional({
    required: false,
    enum: ME_USER_MEDIA_LIST_SORT_VALUES,
    default: USER_MEDIA_LIST_SORT.RECENT,
  })
  @IsOptional()
  @IsIn(ME_USER_MEDIA_LIST_SORT_VALUES)
  sort?: UserMediaListSort = USER_MEDIA_LIST_SORT.RECENT;

  /**
   * Filters by media type (movie or show).
   */
  @ApiPropertyOptional({
    required: false,
    enum: [MediaType.MOVIE, MediaType.SHOW],
    description: 'Filter by media type',
  })
  @IsOptional()
  @IsEnum(MediaType)
  type?: MediaType;
}

/**
 * Query DTO for the history endpoint. Allows narrowing the result to a
 * single state within the history set (watching / completed / paused).
 */
export class MeHistoryListQueryDto extends MeUserMediaListQueryDto {
  @ApiPropertyOptional({
    required: false,
    enum: USER_MEDIA_HISTORY_STATES,
    description: 'Narrow history to a single state (must be one of HISTORY_STATES).',
  })
  @IsOptional()
  @IsIn(USER_MEDIA_HISTORY_STATES)
  state?: UserMediaHistoryState;

  @TitleSearchQuery()
  q?: string;
}

export class MeSearchableListQueryDto extends MeUserMediaListQueryDto {
  @TitleSearchQuery()
  q?: string;
}

/**
 * Represents media summary in owner-only lists.
 */
export class MeUserMediaSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: [MediaType.MOVIE, MediaType.SHOW] })
  type!: MediaType;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty({ type: ImageDto, nullable: true })
  poster!: ImageDto | null;

  @ApiPropertyOptional({ type: Date, nullable: true })
  releaseDate?: Date | null;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 0, maximum: 100 })
  qualityScore?: number | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Alternative title that matched the search query',
  })
  matchedAlternativeTitle?: string | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description:
      'How well the title matches the search query, comparable across lists; higher is better',
  })
  searchRelevance?: number | null;

  @ApiPropertyOptional({ type: CardMetaDto, required: false })
  card?: CardMetaDto;
}

/**
 * Represents a single item in owner-only media lists.
 */
export class MeUserMediaListItemDto extends UserMediaStateDto {
  @ApiProperty({ type: MeUserMediaSummaryDto })
  override mediaSummary!: MeUserMediaSummaryDto;

  @ApiPropertyOptional({
    type: ProgressSummaryDto,
    nullable: true,
    description: 'Episode progress summary (only for shows)',
  })
  progressSummary?: ProgressSummaryDto | null;

  @ApiPropertyOptional({
    type: LibraryContinuePointDto,
    nullable: true,
    description: 'Next episode to watch (shows in the watching and caught-up lists)',
  })
  continuePoint?: LibraryContinuePointDto | null;
}

/**
 * Represents a paginated owner-only media list response.
 */
export class PaginatedMeUserMediaResponseDto {
  @ApiProperty({ type: MeUserMediaListItemDto, isArray: true })
  data!: MeUserMediaListItemDto[];

  @ApiProperty({ type: OffsetPaginationMetaDto })
  meta!: OffsetPaginationMetaDto;
}

/**
 * Aggregated counts for user's lists (activity + saved).
 * Used to render tab badges without fetching full list payloads.
 *
 * Shape mirrors {@link UserListCounts} from the domain layer — the class
 * implements that interface so any shape drift between the domain model and
 * its HTTP contract surfaces as a TypeScript error.
 */
export class MeListCountsResponseDto implements UserListCounts {
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description: 'Items with state=watching (strict, no overlap with paused/dropped)',
  })
  watching!: number;

  @ApiProperty({ type: 'integer', minimum: 0, description: 'Items paused by the user' })
  paused!: number;

  @ApiProperty({ type: 'integer', minimum: 0, description: 'Items dropped by the user' })
  dropped!: number;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description:
      'Titles the user has seen to the end, including shows that are being watched again',
  })
  completed!: number;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description: 'Items caught up on (ongoing shows with all aired episodes watched)',
  })
  caughtUp!: number;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description: 'Saved items in the "for later" list',
  })
  forLater!: number;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description: 'Saved items in the "considering" list',
  })
  considering!: number;
}
