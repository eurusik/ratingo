import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { IsBoolean, IsEnum, IsISO8601, IsOptional, ValidateIf } from 'class-validator';

import { OffsetPaginationMetaDto, OffsetPaginationQueryDto, TitleSearchQuery } from '@/common/dtos';
import { MediaType } from '@/common/enums/media-type.enum';
import {
  USER_MEDIA_STATE_VALUES,
  type UserMediaState,
} from '@/modules/user-media/domain/entities/user-media-state.entity';
import { type Viewing } from '@/modules/user-media/domain/entities/viewing.entity';

import { MeUserMediaSummaryDto } from './me-lists.dto';

export class ViewingDto implements Viewing {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;

  @ApiProperty({
    type: 'integer',
    minimum: 1,
    description: 'Position among the viewings of this title by date: 1 for the earliest',
  })
  number!: number;

  @ApiProperty({ type: Date })
  watchedAt!: Date;

  @ApiProperty({
    description: 'False when the exact date is not known and watchedAt is a stand-in',
  })
  dateKnown!: boolean;
}

export class TitleViewingsDto {
  @ApiProperty({ type: ViewingDto, isArray: true, description: 'Newest first' })
  viewings!: ViewingDto[];
}

export class AddViewingDto {
  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    description: 'When the movie was watched; leave out for a viewing that happened just now',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsISO8601({ strict: true })
  watchedAt?: string;

  @ApiPropertyOptional({
    type: Boolean,
    default: true,
    description: 'False when watchedAt is a stand-in for an unknown date',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  dateKnown?: boolean;
}

export class ChangeViewingDateDto {
  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'When the title was watched; cannot be in the future',
  })
  @IsISO8601({ strict: true })
  watchedAt!: string;
}

export class ViewingHistoryQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({
    required: false,
    enum: [MediaType.MOVIE, MediaType.SHOW],
    description: 'Filter by media type',
  })
  @IsOptional()
  @IsEnum(MediaType)
  type?: MediaType;

  @TitleSearchQuery()
  q?: string;
}

export class ViewingHistoryItemDto {
  @ApiProperty({ type: ViewingDto })
  viewing!: ViewingDto;

  @ApiProperty({ type: String, format: 'uuid' })
  mediaItemId!: string;

  @ApiProperty({ enum: USER_MEDIA_STATE_VALUES })
  state!: UserMediaState['state'];

  @ApiProperty({ type: Number, nullable: true, description: '0-100 rating of the title' })
  rating!: number | null;

  @ApiProperty({ type: MeUserMediaSummaryDto })
  mediaSummary!: MeUserMediaSummaryDto;
}

export class PaginatedViewingHistoryDto {
  @ApiProperty({ type: ViewingHistoryItemDto, isArray: true })
  data!: ViewingHistoryItemDto[];

  @ApiProperty({ type: OffsetPaginationMetaDto })
  meta!: OffsetPaginationMetaDto;
}
