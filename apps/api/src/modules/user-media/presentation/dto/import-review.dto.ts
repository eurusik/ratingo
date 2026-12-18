import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { ImageDto } from '@/common/dtos/image.dto';
import { IMPORT_REVIEW_LIMITS } from '@/modules/user-media/domain/constants/import-review.constants';
import {
  IMPORT_STATE,
  type ImportState,
} from '@/modules/user-media/domain/constants/import.constants';
import { type ImportMediaType } from '@/modules/user-media/domain/entities/import-review';

const MEDIA_TYPES: ImportMediaType[] = ['movie', 'show'];
const MAX_TMDB_ID = 2_147_483_647;

export class ImportReviewMissingTitleDto {
  @ApiProperty({ format: 'uuid' })
  itemId!: string;

  @ApiProperty({ example: 'kinorium' })
  source!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Королева сліз' })
  title!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Queen of Tears' })
  searchTitle!: string | null;

  @ApiProperty({ type: Number, nullable: true, example: 2024 })
  year!: number | null;

  @ApiProperty({ enum: MEDIA_TYPES, nullable: true })
  type!: ImportMediaType | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Rating on the 0-100 scale' })
  rating!: number | null;

  @ApiProperty({ enum: Object.values(IMPORT_STATE) })
  state!: ImportState;

  @ApiProperty({ example: 16, description: 'Watched episodes the file had for this title' })
  episodeCount!: number;

  @ApiProperty({ format: 'date-time' })
  importedAt!: string;
}

export class ImportReviewShowDto {
  @ApiProperty({ format: 'uuid' })
  itemId!: string;

  @ApiProperty({ format: 'uuid' })
  mediaItemId!: string;

  @ApiProperty({ example: 'Король Талси' })
  title!: string;

  @ApiProperty({ example: 'korol-talsi' })
  slug!: string;

  @ApiProperty({ type: ImageDto, nullable: true })
  poster!: ImageDto | null;

  @ApiProperty({ type: Number, nullable: true, example: 2022 })
  year!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Rating on the 0-100 scale' })
  rating!: number | null;
}

export class ImportReviewDto {
  @ApiProperty({ type: [ImportReviewMissingTitleDto] })
  missingTitles!: ImportReviewMissingTitleDto[];

  @ApiProperty({
    type: [ImportReviewShowDto],
    description:
      'Imported shows marked watched with no episode marked, so their progress is unknown',
  })
  showsWithoutProgress!: ImportReviewShowDto[];
}

export class ImportReviewSummaryDto {
  @ApiProperty({
    example: 37,
    description: 'Titles the import could not find, duplicates counted once',
  })
  missingTitles!: number;

  @ApiProperty({ example: 12, description: 'Imported shows with unknown progress' })
  showsWithoutProgress!: number;

  @ApiProperty({
    example: false,
    description: 'The user closed the hint on the watched list; it never comes back',
  })
  hintDismissed!: boolean;
}

export class ImportTitleCandidateDto {
  @ApiProperty({ example: 1399 })
  tmdbId!: number;

  @ApiProperty({ enum: MEDIA_TYPES })
  type!: ImportMediaType;

  @ApiProperty({ example: 'Гра престолів' })
  title!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Game of Thrones' })
  originalTitle!: string | null;

  @ApiProperty({ type: Number, nullable: true, example: 2011 })
  year!: number | null;

  @ApiProperty({ type: ImageDto, nullable: true })
  poster!: ImageDto | null;
}

export class ImportCandidatesQueryDto {
  @ApiPropertyOptional({ description: 'Search text; the title from the file when omitted' })
  @IsOptional()
  @IsString()
  @MaxLength(IMPORT_REVIEW_LIMITS.QUERY_LENGTH)
  query?: string;
}

export class MatchImportItemDto {
  @ApiProperty({ example: 1399, minimum: 1, maximum: MAX_TMDB_ID })
  @IsInt()
  @Min(1)
  @Max(MAX_TMDB_ID)
  tmdbId!: number;

  @ApiProperty({ enum: MEDIA_TYPES })
  @IsIn(MEDIA_TYPES)
  type!: ImportMediaType;
}

export class MarkShowsWatchedDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    description: 'Review items of shows to mark fully watched',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(IMPORT_REVIEW_LIMITS.LIST)
  @IsUUID('all', { each: true })
  itemIds!: string[];
}

export class ShowsWatchedDto {
  @ApiProperty({ example: 18, description: 'Shows marked watched and taken off the review list' })
  shows!: number;

  @ApiProperty({ example: 412, description: 'Aired episodes marked watched across those shows' })
  episodes!: number;
}
